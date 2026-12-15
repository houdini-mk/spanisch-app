// Lernstand. Wird auf dem Gerät gespeichert und (nach Anmeldung) abgeglichen.
//
// cards: { "v:<Wort>": {s,d,last,due,reps,lapses} }  FSRS-Karten; Arten:
//        v: Wort, o: eigenes Wort, g: Grammatikthema, q: falsch beantwortete Aufgabe, f: falsch gebildete Verbform
// skill: { <Thema>: {n, ok, t, r:[0|1,…]} }            Trefferquote je Grammatikthema (letzte 12)
// verbs: { <Zeit>:  {n, ok, t, r:[…]} }                dasselbe je Zeitform
// seen:  { <Aufgabe>: t }                              zuletzt gesehen, damit sich Aufgaben abwechseln
// read:  { "n:<id>" | "t:<id>" | "y:<id>" | "c:<id>": t }  Gelesenes, Gesehenes
// own:   { <Grundform>: {es, de, ex, t, del} }         selbst gemerkte Wörter
// days:  { "2026-12-15": {reviews, words, seconds} }
// place: t des letzten Einstufungstests
import { review as fsrsReview, stage } from './fsrs.js';

const KEY = 'es.state.v1';
export const RECENT = 12;
const NEWS_KEEP = 120 * 86400000;

export const emptyState = () => ({ cards: {}, skill: {}, verbs: {}, seen: {}, read: {}, own: {}, days: {}, place: 0 });

export function dayKey(ms = Date.now()) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function endOfDay(ms = Date.now()) { const d = new Date(ms); d.setHours(23, 59, 59, 999); return d.getTime(); }

// ---------------------------------------------------------------- Zusammenführen (zwei Geräte)
const packCard = (c) => `${c.s}|${c.d}|${c.last}|${c.due}|${c.reps}|${c.lapses}`;
const unpackCard = (s) => { const [a, b, c, d, e, f] = s.split('|').map(Number); return { s: a, d: b, last: c, due: d, reps: e, lapses: f }; };
/** Der größere Wert; bei Gleichstand entscheidet der Inhalt, damit beide Geräte dasselbe wählen */
const maxBy = (a, b, f, tie) => (!a ? b : !b ? a : f(b) > f(a) || (f(b) === f(a) && tie(b) > tie(a)) ? b : a);
function mergeMap(a = {}, b = {}, pick) {
  const out = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out[k] = pick(a[k], b[k]);
  return out;
}

export function mergeStates(a, b) {
  const stat = (x, y) => maxBy(x, y, (s) => s.n, (s) => `${s.ok}|${s.t}|${s.r.join('')}`);
  const newest = (x, y) => Math.max(x || 0, y || 0);
  return {
    cards: mergeMap(a.cards, b.cards, (x, y) => maxBy(x, y, (c) => c.last * 1000 + c.reps, packCard)),
    skill: mergeMap(a.skill, b.skill, stat),
    verbs: mergeMap(a.verbs, b.verbs, stat),
    seen: mergeMap(a.seen, b.seen, newest),
    read: mergeMap(a.read, b.read, newest),
    own: mergeMap(a.own, b.own, (x, y) => maxBy(x, y, (o) => o.t, (o) => JSON.stringify([o.es, o.de, o.ex, !!o.del]))),
    days: mergeMap(a.days, b.days, (x = {}, y = {}) => ({ reviews: newest(x.reviews, y.reviews), words: newest(x.words, y.words), seconds: newest(x.seconds, y.seconds) })),
    place: newest(a.place, b.place),
  };
}

// ---- Aufteilung für Firestore: meta, own und 8 Karten-Dokumente
export const SHARDS = 8;
export const DOCS = ['meta', 'own', ...Array.from({ length: SHARDS }, (_, i) => 'cards' + i)];
export function shardOf(key) {
  let x = 0;
  for (let i = 0; i < key.length; i++) x = (x * 31 + key.charCodeAt(i)) >>> 0;
  return 'cards' + (x % SHARDS);
}
export function toDocs(s) {
  const docs = { meta: { v: 1, skill: s.skill, verbs: s.verbs, seen: s.seen, read: s.read, days: s.days, place: s.place }, own: { w: s.own } };
  for (let i = 0; i < SHARDS; i++) docs['cards' + i] = { c: {} };
  for (const [k, c] of Object.entries(s.cards)) docs[shardOf(k)].c[k] = packCard(c);
  return docs;
}
export function fromDoc(name, data) {
  const s = emptyState();
  if (!data) return s;
  if (name === 'meta') for (const k of ['skill', 'verbs', 'seen', 'read', 'days', 'place']) s[k] = data[k] || s[k];
  else if (name === 'own') s.own = data.w || {};
  else for (const [k, v] of Object.entries(data.c || {})) s.cards[k] = unpackCard(v);
  return s;
}
export const hasContent = (name, d) => (name === 'meta' ? !!(d.place || Object.keys(d.days).length || Object.keys(d.skill).length || Object.keys(d.read).length)
  : Object.keys(name === 'own' ? d.w : d.c).length > 0);

// ---------------------------------------------------------------- Speicher
/** Gewichtete Trefferquote: Neueres zählt mehr, ein kleiner Vorbehalt bei wenigen Antworten */
export function accuracy(r) {
  if (!r?.length) return null;
  let w = 1, sum = 0.25, total = 0.5;
  for (let i = r.length - 1; i >= 0; i--) { sum += w * r[i]; total += w; w *= 0.88; }
  return sum / total;
}

class Store {
  constructor() {
    this.state = emptyState();
    try { const s = localStorage.getItem(KEY); if (s) this.state = { ...emptyState(), ...JSON.parse(s) }; } catch { /* leer beginnen */ }
    const old = Date.now() - NEWS_KEEP;
    for (const [k, t] of Object.entries(this.state.read)) if (k.startsWith('n:') && t < old) delete this.state.read[k];
    this.listeners = new Set();
    this.dirty = new Set();
  }
  onChange(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
  save(docs = []) {
    docs.forEach((d) => this.dirty.add(d));
    try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch { /* Speicher voll oder gesperrt */ }
    if (docs.length) this.listeners.forEach((f) => f());
  }
  /** Entfernten Stand einmischen, ohne ihn als lokale Änderung zu melden */
  merge(partial) { this.state = mergeStates(this.state, { ...emptyState(), ...partial }); this.save(); }

  // ---- Karten
  card(key) { return this.state.cards[key] || null; }
  rate(key, rating, now = Date.now()) {
    const next = fsrsReview(this.state.cards[key], rating, now);
    this.state.cards[key] = next;
    this.save([shardOf(key)]);
    return next;
  }
  stageOf(key) { return stage(this.card(key)); }
  due(prefix, now = Date.now()) {
    const limit = endOfDay(now);
    return Object.entries(this.state.cards).filter(([k, c]) => k.startsWith(prefix) && c.due <= limit).sort((a, b) => a[1].due - b[1].due).map(([k]) => k);
  }

  // ---- Grammatik und Verben
  _stat(map, key, ok, now) {
    const s = map[key] || { n: 0, ok: 0, t: 0, r: [] };
    map[key] = { n: s.n + 1, ok: s.ok + (ok ? 1 : 0), t: now, r: [...s.r, ok ? 1 : 0].slice(-RECENT) };
  }
  grammar(topic, itemId, ok, now = Date.now()) {
    this._stat(this.state.skill, topic, ok, now);
    this.state.seen[itemId] = now;
    const g = this.card('g:' + topic), q = 'q:' + itemId;
    if (!ok) this.rate('g:' + topic, 1, now);
    else if (!g || g.due <= endOfDay(now)) this.rate('g:' + topic, 3, now);
    if (!ok || (this.card(q) && this.card(q).due <= endOfDay(now))) this.rate(q, ok ? 3 : 1, now);
    this.save(['meta']);
  }
  verb(key, tense, ok, now = Date.now()) {
    this._stat(this.state.verbs, tense, ok, now);
    const f = 'f:' + key;
    if (!ok || (this.card(f) && this.card(f).due <= endOfDay(now))) this.rate(f, ok ? 3 : 1, now);
    this.save(['meta']);
  }
  /** Beherrschung 0–1 oder null, wenn noch nie geübt */
  mastery(topic) { return accuracy(this.state.skill[topic]?.r); }
  /** new | gap | shaky | solid | secure */
  level(topic) {
    const m = this.mastery(topic);
    if (m === null) return 'new';
    if (m < 0.5) return 'gap';
    if (m < 0.78) return 'shaky';
    return m >= 0.9 && (this.card('g:' + topic)?.s || 0) >= 14 && this.state.skill[topic].n >= 8 ? 'secure' : 'solid';
  }

  // ---- Eigene Wörter, Gelesenes
  addOwn(lemma, { es, de, ex }) { this.state.own[lemma] = { es, de, ex: ex || '', t: Date.now() }; this.save(['own']); }
  removeOwn(lemma) { const o = this.state.own[lemma]; if (o) { this.state.own[lemma] = { es: o.es, de: o.de, ex: '', t: Date.now(), del: true }; this.save(['own']); } }
  hasOwn(lemma) { const o = this.state.own[lemma]; return !!o && !o.del; }
  ownWords() { return Object.entries(this.state.own).filter(([, o]) => !o.del).map(([k, o]) => ({ id: k, key: 'o:' + k, lemma: k, own: true, ...o })).sort((a, b) => b.t - a.t); }
  markRead(id) { this.state.read[id] = Date.now(); this.save(['meta']); }
  isRead(id) { return !!this.state.read[id]; }
  setPlaced() { this.state.place = Date.now(); this.save(['meta']); }

  // ---- Lerntage
  addActivity({ reviews = 0, words = 0, seconds = 0 }, now = Date.now()) {
    const k = dayKey(now), d = this.state.days[k] || { reviews: 0, words: 0, seconds: 0 };
    this.state.days[k] = { reviews: d.reviews + reviews, words: d.words + words, seconds: d.seconds + Math.round(seconds) };
    this.save(['meta']);
  }
  today(now = Date.now()) { return this.state.days[dayKey(now)] || { reviews: 0, words: 0, seconds: 0 }; }
  /** Lerntage gesamt und aktuelle Serie (zwei freie Tage halten die Serie) */
  streak(now = Date.now()) {
    const set = new Set(Object.keys(this.state.days).filter((k) => { const d = this.state.days[k]; return d.seconds > 0 || d.reviews > 0 || d.words > 0; }));
    let current = 0, free = 2;
    const d = new Date(now);
    if (!set.has(dayKey(d.getTime()))) d.setDate(d.getDate() - 1);
    for (let i = 0; i < 3660; i++) {
      if (set.has(dayKey(d.getTime()))) current++;
      else if (free > 0 && current > 0) free--;
      else break;
      d.setDate(d.getDate() - 1);
    }
    return { total: set.size, current };
  }

  exportText() { return JSON.stringify({ app: 'spanisch', v: 1, t: Date.now(), state: this.state }); }
  importText(text) {
    const o = JSON.parse(text);
    if (o.app !== 'spanisch' || typeof o.state?.cards !== 'object') throw new Error('keine Sicherung dieser App');
    this.merge(o.state);
    this.save(DOCS);
  }
}
export const store = new Store();

// Stellt die Tageseinheit zusammen: Wiederholung, ein Schwerpunkt bei der schwächsten Grammatik, Verbformen, ein Artikel.
import { store, dayKey } from './state.js';
import { settings } from '../settings.js';
import { shuffle, take } from '../util.js';
import { VERBS, conjugate, isIrregular } from './conj.js';
import { pickArticle } from './news.js';

const DAY = 86400000;

// ---------------------------------------------------------------- Grammatik
/** Je höher, desto dringender */
export function priority(t, now = Date.now()) {
  const s = store.state.skill[t.id], m = store.mastery(t.id), card = store.card('g:' + t.id);
  let p = m === null ? (t.level === 'B1' ? 0.62 : 0.35) : 1 - m;
  if (t.level === 'B2') p *= 0.85;
  if (card && card.due <= now + DAY / 2) p += 0.2;
  if (s && now - s.t < 18 * 3600000) p -= 0.5; // heute schon geübt
  return p;
}
export const ranked = (topics) => topics.map((t) => [t, priority(t)]).sort((a, b) => b[1] - a[1]).map(([t]) => t);

/** Aufgaben eines Themas: schwierigere Formen, sobald es sitzt; lange nicht Gesehenes zuerst */
export function pickItems(topic, n, kinds) {
  const m = store.mastery(topic.id) ?? 0.4;
  const order = m < 0.5 ? { c: 0, f: 1, t: 2, d: 4 } : m < 0.78 ? { t: 0, f: 1, c: 2, d: 2 } : { d: 0, t: 0, f: 1, c: 3 };
  const now = Date.now();
  const score = (i) => {
    const ago = (now - (store.state.seen[i.id] || 0)) / DAY;
    return order[i.k] * 1.2 - Math.min(ago, 30) / 5 + Math.random() * 1.5;
  };
  const pool = topic.items.filter((i) => !kinds || kinds.includes(i.k));
  const chosen = take(pool.map((i) => [i, score(i)]).sort((a, b) => a[1] - b[1]).map(([i]) => i), n);
  return chosen.sort((a, b) => 'cftd'.indexOf(a.k) - 'cftd'.indexOf(b.k)).map((i) => ({ t: 'g', item: i, topic: topic.id }));
}
export const topicBlock = (topic, n, intro = true) => [...(intro ? [{ t: 'intro', topic: topic.id }] : []), ...pickItems(topic, n)];

/** Gemischte Wiederholung: zuerst falsch beantwortete Aufgaben, dann fällige Themen */
export function mixed(data, n, exclude) {
  const out = [];
  for (const k of store.due('q:')) {
    const i = data.item.get(k.slice(2));
    if (i && i.topic !== exclude && out.length < Math.ceil(n * 0.6)) out.push({ t: 'g', item: i, topic: i.topic });
  }
  const due = store.due('g:').map((k) => data.topic.get(k.slice(2))).filter((t) => t && t.id !== exclude);
  const rest = ranked(data.topics).filter((t) => store.state.skill[t.id] && t.id !== exclude && !due.includes(t));
  for (const t of [...due, ...rest]) {
    if (out.length >= n) break;
    if (out.some((x) => x.topic === t.id)) continue;
    out.push(...pickItems(t, 1));
  }
  return shuffle(out);
}

// ---------------------------------------------------------------- Vokabeln
export const introducedToday = () => store.today().words;
export function newWords(data, n) {
  const off = new Set(settings.get('themesOff'));
  const own = store.ownWords().filter((w) => !store.card(w.key));
  const byTheme = new Map();
  for (const w of data.words) if (!store.card(w.key) && !off.has(w.theme)) byTheme.set(w.theme, [...(byTheme.get(w.theme) || []), w]);
  // Reihum aus den Themen, damit die Einheit abwechslungsreich bleibt; Startthema wechselt täglich
  const lists = [...byTheme.values()], out = take(own, n), start = Number(dayKey().replace(/-/g, '')) % (lists.length || 1);
  for (let r = 0; out.length < n && r < 200; r++) {
    if (!lists.some((l) => l.length > Math.floor(r / lists.length))) break;
    const w = lists[(start + r) % lists.length][Math.floor(r / lists.length)];
    if (w) out.push(w);
  }
  return out;
}
export function wordByKey(data, key) {
  const id = key.slice(2);
  if (key.startsWith('v:')) return data.word.get(id);
  const o = store.state.own[id];
  return o && !o.del ? { id, key, lemma: id, own: true, ...o } : null;
}
export const dueWords = (data) => [...store.due('v:'), ...store.due('o:')].map((k) => wordByKey(data, k)).filter(Boolean);

// ---------------------------------------------------------------- Verbformen
export const TRAIN = ['indef', 'imperf', 'subj', 'fut', 'cond', 'perf', 'subjimp', 'imp', 'impneg', 'pres', 'plus'];
const persons = (tense) => (tense.startsWith('imp') && tense !== 'imperf' ? [1, 2, 4, 5] : [0, 1, 2, 3, 4, 5]).filter((p) => p !== 4 || settings.get('vosotros'));
export function verbTask(tense, inf) {
  const top = VERBS.slice(0, 1 + Math.floor(Math.random() * VERBS.length)).filter((v) => v.inf !== 'haber');
  for (let i = 0; i < 40; i++) {
    const v = inf ? VERBS.find((x) => x.inf === inf) || { inf, de: '' } : top[Math.floor(Math.random() * top.length)] || VERBS[0];
    const ps = persons(tense), p = ps[Math.floor(Math.random() * ps.length)];
    if (!conjugate(v.inf)[tense][p]) continue;
    if (['caber', 'ocurrir', 'llover'].includes(v.inf) && p !== 2 && p !== 5) continue;
    if (['poder', 'deber', 'valer', 'ocurrir', 'caber', 'nacer', 'parecer', 'soler'].includes(v.inf) && tense.startsWith('imp') && tense !== 'imperf') continue;
    // Unregelmäßiges häufiger üben: regelmäßige Formen nur in jedem dritten Fall nehmen
    if (!inf && !isIrregular(v.inf, tense, p) && Math.random() > 0.35) continue;
    return { t: 'verb', key: `${v.inf}|${tense}|${p}`, inf: v.inf, de: v.de, tense, p };
  }
  return { t: 'verb', key: `tener|${TRAIN.includes(tense) ? tense : 'pres'}|2`, inf: 'tener', de: 'haben', tense, p: 2 };
}
export function verbBlock(n, tenses) {
  const out = [], keys = new Set();
  const add = (s) => { if (!keys.has(s.key)) { keys.add(s.key); out.push(s); } };
  for (const k of store.due('f:')) {
    const [inf, tense, p] = k.slice(2).split('|');
    if (tenses && !tenses.includes(tense)) continue;
    if (out.length < Math.ceil(n / 2)) add({ t: 'verb', key: k.slice(2), inf, de: VERBS.find((v) => v.inf === inf)?.de || '', tense, p: Number(p) });
  }
  const list = tenses || TRAIN;
  const weight = (t) => { const r = store.state.verbs[t]?.r; const m = r?.length ? r.reduce((a, b) => a + b, 0) / r.length : 0.55; return 0.15 + (1 - m) + (['indef', 'subj', 'imperf'].includes(t) ? 0.25 : 0); };
  for (let i = 0; out.length < n && i < 200; i++) {
    let x = Math.random() * list.reduce((a, t) => a + weight(t), 0), pick = list[0];
    for (const t of list) { x -= weight(t); if (x <= 0) { pick = t; break; } }
    add(verbTask(pick));
  }
  return shuffle(out);
}

// ---------------------------------------------------------------- Tageseinheit
export function dailyPlan(data, daily) {
  const m = settings.get('minutes'), f = m / 15;
  const left = Math.max(0, m - Math.round(store.today().seconds / 60));
  const again = left < m * 0.3; // Tagesziel fast erreicht: eine kürzere Zusatzrunde
  const k = again ? Math.min(f, 0.5) : f;
  const due = dueWords(data);
  const focus = ranked(data.topics)[0];
  const quota = Math.max(0, Math.round(m / 3) - introducedToday());
  const fresh = due.length > 45 * f ? 0 : Math.min(quota, Math.round(5 * k) || 1);
  return {
    reviews: due.slice(0, Math.max(6, Math.round(24 * k))), dueTotal: due.length,
    words: newWords(data, fresh), focus, focusCount: Math.max(4, Math.min(10, Math.round(6 * k))),
    mixedCount: Math.max(2, Math.round(4 * k)), verbCount: Math.max(3, Math.round(6 * k)),
    article: m >= 10 && daily ? pickArticle(daily.news, (id) => store.isRead(id)) : null, again,
  };
}
export function dailySteps(data, plan) {
  const words = plan.words.map((w) => ({ t: 'new', w }));
  const known = (store.mastery(plan.focus.id) ?? 0) >= 0.78;
  return [
    ...plan.reviews.map((w) => ({ t: 'v', w })),
    ...words,
    ...topicBlock(plan.focus, plan.focusCount, !known),
    ...shuffle(plan.words).map((w) => ({ t: 'v', w, first: true })),
    ...mixed(data, plan.mixedCount, plan.focus.id),
    ...verbBlock(plan.verbCount),
    ...(plan.article ? [{ t: 'news', a: plan.article }] : []),
  ];
}
/** Einstufung: je Thema eine Aufgabe, bei der Raten wenig hilft */
export function placementSteps(data) {
  return shuffle(data.topics).sort((a, b) => a.level.localeCompare(b.level)).map((t) => {
    const pool = t.items.filter((i) => i.k === 't'), item = shuffle(pool.length ? pool : t.items.filter((i) => i.k !== 'd'))[0];
    return { t: 'g', item, topic: t.id, test: true };
  });
}

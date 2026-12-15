// Erzeugt Aufgaben zu einem Presseartikel (Überschrift + Vorspann). Alles entsteht aus dem Original, nichts wird umgeschrieben.
import { lookup } from './dict.js';
import { TENSES } from './conj.js';
import { shuffle, rnd } from '../util.js';

const WORD = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+/g;
const PREP = ['por', 'para', 'a', 'en', 'con', 'desde', 'hasta', 'sobre', 'entre', 'contra', 'sin', 'tras'];
const PREP_NEAR = { por: ['para', 'de', 'con'], para: ['por', 'a', 'en'], a: ['en', 'de', 'por'], en: ['a', 'de', 'con'], con: ['de', 'por', 'sin'], desde: ['de', 'hasta', 'en'], hasta: ['desde', 'a', 'para'], sobre: ['en', 'por', 'de'], entre: ['en', 'con', 'de'], contra: ['para', 'con', 'sobre'], sin: ['con', 'de', 'por'], tras: ['antes', 'para', 'sobre'] };
const SKIP = new Set(['haber', 'ser', 'estar', 'ir', 'ver']);

export function sentences(a) {
  return [a.title, ...a.text].flatMap((p) => p.split(/(?<=[.!?…]["»”]?)\s+(?=[¿¡"«“]?[A-ZÁÉÍÓÚÑ])/)).map((s) => s.trim()).filter((s) => s.length > 25);
}
/** Eindeutig bestimmbare Verbformen eines Satzes */
export function verbsIn(s) {
  const out = [];
  for (const m of s.matchAll(WORD)) {
    const w = m[0];
    if (w.length < 4 || (m.index > 0 && w[0] !== w[0].toLowerCase())) continue;
    const r = lookup(w);
    const byWord = r.entries.filter((e) => e.lemma === w.toLowerCase() && e.pos !== 'v');
    if (byWord.length || r.entries.some((e) => e.pos !== 'v') || !r.forms.length) continue;
    const t = new Set(r.forms.map((f) => f.inf + f.tense));
    const f = r.forms.find((x) => x.p === 2) || r.forms[0]; // „había“: in der Presse fast immer 3. Person
    // „hablamos“ ist Präsens und Indefinido: nur Formen mit genau einer Lesart nehmen
    if (t.size !== 1 || SKIP.has(f.inf) || ['part', 'ger', 'imp', 'subjimp'].includes(f.tense)) continue;
    const before = s.slice(0, m.index).split(/\s+/).filter(Boolean).pop()?.toLowerCase();
    if (['el', 'la', 'un', 'una', 'los', 'las', 'su', 'de', 'del', 'al'].includes(before) && f.tense !== 'fut') continue;
    out.push({ word: w, at: m.index, ...f });
  }
  return out;
}
const blank = (s, at, len) => s.slice(0, at) + '___' + s.slice(at + len);

/** Bis zu drei Aufgaben. all: übrige Artikel als falsche Überschriften */
export function newsTasks(a, all) {
  const tasks = [];
  const text = a.text.join(' ');
  const others = shuffle(all.filter((x) => x.id !== a.id && x.topic === a.topic && x.title !== a.title)).slice(0, 2);
  if (text.length > 60 && others.length === 2) tasks.push({ k: 'title', options: shuffle([a.title, ...others.map((o) => o.title)]), answer: a.title });
  const ss = sentences(a);
  const vs = shuffle(ss.flatMap((s) => verbsIn(s).map((v) => ({ s, v }))));
  const gap = vs.find((x) => x.v.tense !== 'pres') || vs[0];
  if (gap) tasks.push({ k: 'verb', q: blank(gap.s, gap.v.at, gap.v.word.length), full: gap.s, answer: gap.v.word, inf: gap.v.inf, tense: gap.v.tense, p: gap.v.p });
  const other = vs.find((x) => x !== gap && x.v.word !== gap?.v.word && x.v.tense !== 'pres');
  if (other && rnd.bool()) {
    const t = other.v.tense, wrong = shuffle(['pres', 'imperf', 'indef', 'fut', 'cond', 'subj'].filter((x) => x !== t)).slice(0, 2);
    tasks.push({ k: 'tense', s: other.s, word: other.v.word, inf: other.v.inf, answer: t, options: shuffle([t, ...wrong]).map((x) => [x, TENSES[x].de]) });
  } else {
    const ps = shuffle(ss.flatMap((s) => [...s.matchAll(WORD)].filter((m) => m.index > 0 && PREP.includes(m[0])).map((m) => ({ s, w: m[0], at: m.index }))));
    const p = ps.find((x) => ['por', 'para'].includes(x.w)) || ps[0];
    if (p) tasks.push({ k: 'prep', q: blank(p.s, p.at, p.w.length), full: p.s, answer: p.w, options: shuffle([p.w, ...PREP_NEAR[p.w].slice(0, 2)]) });
  }
  return tasks;
}
/** Nächster ungelesener Artikel; wechselt durch die Themenbereiche */
export function pickArticle(news, isRead, avoid = []) {
  const fresh = news.filter((n) => !isRead('n:' + n.id) && n.text.join(' ').length > 90);
  const pool = fresh.filter((n) => !avoid.includes(n.topic));
  return rnd.pick((pool.length ? pool : fresh).slice(0, 12)) || null;
}

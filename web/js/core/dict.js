// Wörterbuch (data/dict.txt): Grundform|Wortart[:Genus]|Deutsch|Englisch|Französisch|Russisch|Formen
import { conjugate, formIndex, TENSES, PERSONS } from './conj.js';

let loading = null, entries = [], byForm = null, verbForms = null;

function parse(text) {
  byForm = new Map();
  const put = (k, e) => { const l = byForm.get(k); if (!l) byForm.set(k, [e]); else if (!l.includes(e)) l.push(e); };
  for (const line of (text + '\n' + EXTRA).split('\n')) {
    if (!line) continue;
    const [lemma, p, de, en, fr, ru, forms] = line.split('|');
    const [pos, g] = p.split(':');
    const e = { lemma, pos, g, de, en, fr, ru, rank: entries.length };
    entries.push(e);
    put(lemma.toLowerCase(), e);
    if (forms) for (const f of forms.split(',')) put(f, e);
  }
}
export function loadDict() {
  return loading || (loading = fetch('data/dict.txt').then((r) => { if (!r.ok) throw new Error('dict ' + r.status); return r.text(); }).then(parse).catch((e) => { loading = null; throw e; }));
}
const verbs = () => verbForms || (verbForms = formIndex(entries.filter((e) => e.pos === 'v' && /([aei]r|ír)$/.test(e.lemma)).map((e) => e.lemma)));

/** Kleinwörter und moderne Wörter, die der Wortliste fehlen */
const EXTRA = `al|prep|an den, zum (a + el)|to the|au|к|
del|prep|des, vom (de + el)|of the|du|от|
no|adv|nein, nicht|no, not|non, ne … pas|нет, не|
ni|conj|und nicht, noch; nicht einmal|neither, nor|ni|ни|
vos|pron|du (Argentinien, Uruguay, Mittelamerika)|you|tu|ты|
internet|n:mf|Internet|internet|internet|интернет|
subjuntivo|n:m|Subjuntivo|subjunctive|subjonctif|сослагательное наклонение|
auto|n:m|Auto (Lateinamerika)|car|auto|авто|autos
ajedrecista|n:mf|Schachspieler, Schachspielerin|chess player|joueur d'échecs|шахматист|ajedrecistas
reguetón|n:m|Reggaeton|reggaeton|reggaeton|реггетон|`;
const deacc = (s) => s.replace(/[áéíóú]/g, (c) => 'aeiou'['áéíóú'.indexOf(c)]);
/** Formen, die in der Wortliste fehlen: Plural, weiblich, angehängte Pronomen */
function guesses(w) {
  const out = [];
  if (w.endsWith('es')) out.push(w.slice(0, -2), w.slice(0, -3) + 'z');
  if (w.endsWith('s')) out.push(w.slice(0, -1));
  if (/as?$/.test(w)) out.push(w.replace(/as?$/, 'o'), w.replace(/as?$/, ''));
  if (w.endsWith('mente')) out.push(w.slice(0, -5), w.slice(0, -6) + 'o');
  if (/ísimo?a?s?$/.test(w)) out.push(w.replace(/ísim[oa]s?$/, 'o'));
  const m = w.match(/^(.*?(?:[aeiáéí]r|ndo|[aeiáéí]))(?:me|te|se|nos|os)?(?:lo|la|los|las|le|les)?$/);
  if (m && m[1] !== w) out.push(m[1], deacc(m[1]));
  return out;
}

/** Nachschlagen. Liefert { word, entries, forms:[{inf,tense,p}] } */
export function lookup(raw) {
  const word = raw.toLowerCase();
  let list = byForm?.get(word) || [];
  let forms = verbs().get(word) || [];
  if (!list.length && !forms.length) {
    for (const g of guesses(word)) {
      list = byForm.get(g) || []; forms = verbs().get(g) || [];
      if (list.length || forms.length) break;
    }
  }
  if (!list.length) list = forms.map((f) => byForm.get(f.inf)?.find((e) => e.pos === 'v')).filter(Boolean);
  const infs = new Set(list.filter((e) => e.pos === 'v').map((e) => e.lemma));
  return { word, entries: [...new Set(list)].sort((a, b) => a.rank - b.rank).slice(0, 4), forms: forms.filter((f) => infs.has(f.inf)) };
}
export const ready = () => !!byForm;

/** Suche nach spanischem oder deutschem Wort */
export function search(q, max = 40) {
  q = q.trim().toLowerCase();
  if (q.length < 2) return [];
  const f = deacc(q), exact = new Set(byForm.get(q) || []), a = [], b = [], c = [];
  for (const e of entries) {
    if (exact.has(e)) continue;
    const l = deacc(e.lemma.toLowerCase()), de = e.de.toLowerCase().split(/[,;]\s*/);
    if (l === f || de.includes(q)) a.push(e); else if (l.startsWith(f)) b.push(e); else if (q.length > 3 && de.some((x) => x.startsWith(q))) c.push(e);
  }
  return [...exact, ...a, ...b, ...c].slice(0, max);
}
export const article = (e) => (e.pos !== 'n' ? '' : e.g === 'f' ? (/^(agua|águila|alma|arma|aula|hambre|área|hacha|ala|ave|arpa|habla|acta|ancla)$/.test(e.lemma) ? 'el ' : 'la ') : e.g === 'm' ? 'el ' : e.g === 'mf' ? 'el/la ' : '');
export const POS = { n: ['Substantiv', 'sustantivo'], v: ['Verb', 'verbo'], adj: ['Adjektiv', 'adjetivo'], adv: ['Adverb', 'adverbio'], prep: ['Präposition', 'preposición'], conj: ['Konjunktion', 'conjunción'], pron: ['Pronomen', 'pronombre'], art: ['Artikel', 'artículo'], num: ['Zahlwort', 'numeral'], interj: ['Ausruf', 'interjección'], prop: ['Name', 'nombre propio'] };
/** „Indefinido, él / ella“ */
export function formLabel(f) {
  if (f.tense === 'ger') return 'Gerundio'; if (f.tense === 'part') return 'Participio';
  return `${TENSES[f.tense].de}, ${PERSONS[f.p]}`;
}
export const canConjugate = (e) => { try { return e.pos === 'v' && /([aei]r|ír)$/.test(e.lemma) && !!conjugate(e.lemma); } catch { return false; } };

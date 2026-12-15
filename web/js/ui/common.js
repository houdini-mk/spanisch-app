// Gemeinsame Oberflächenbausteine.
import { h } from '../util.js';
import { ctx, T, isEs } from '../ctx.js';
import { settings } from '../settings.js';
import { store } from '../core/state.js';
import { say, stop } from '../audio.js';
import { loadDict, lookup, article, POS, formLabel, canConjugate, ready } from '../core/dict.js';
import { bridge, isApp } from '../platform.js';

export function btn(label, onclick, opts = {}) {
  return h('button', { class: 'btn ' + (opts.kind || 'primary') + (opts.cls ? ' ' + opts.cls : ''), disabled: opts.disabled, onclick }, label);
}
export const progress = (frac, cls = '') => h('div', { class: 'bar ' + cls }, h('div', { class: 'bar-fill', style: { width: Math.max(0, Math.min(1, frac)) * 100 + '%' } }));
export const speakBtn = (text, cls = '') => h('button', { class: 'icon-btn ' + cls, 'aria-label': T('Anhören', 'Escuchar'), onclick: (e) => { e.stopPropagation(); say(text); } }, '🔊');

/** **fett** und *kursiv* */
export function md(text) {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).map((p) => (p.startsWith('**') ? h('b', null, p.slice(2, -2)) : p.startsWith('*') && p.length > 2 ? h('i', { lang: 'es' }, p.slice(1, -1)) : p));
}

/** Links nach außen: in der App über den Browser des Geräts */
export function openLink(url) {
  if (isApp && bridge.openUrl) bridge.openUrl(url); else window.open(url, '_blank', 'noopener');
}
export const linkBtn = (label, url, kind = 'outline') => btn(label, () => openLink(url), { kind });

// ---------------------------------------------------------------- Dialoge
export function modal({ title, body, buttons }) {
  const before = document.activeElement;
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); before?.focus?.({ preventScroll: true }); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const back = h('div', { class: 'modal-back', onclick: (e) => { if (e.target === back) close(); } },
    h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': typeof title === 'string' ? title : '' },
      title ? h('h2', null, title) : null,
      h('div', { class: 'modal-body' }, body),
      h('div', { class: 'modal-actions' }, (buttons || [{ label: 'OK', kind: 'primary' }]).map((b) =>
        h('button', { class: 'btn ' + (b.kind || 'text'), onclick: () => { if (b.keep) return b.onclick(); close(); b.onclick?.(); } }, b.label)))));
  document.addEventListener('keydown', onKey);
  document.body.appendChild(back);
  return { close };
}
export const infoDialog = (title, text) => modal({ title, body: h('p', { class: 'pre' }, text) });
export function toast(text) {
  document.querySelector('.toast')?.remove();
  const t = h('div', { class: 'toast', role: 'status' }, text);
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

// ---------------------------------------------------------------- Antippbare Texte
const TOKEN = /([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)/;
/** Spanischer Text, jedes Wort nachschlagbar. mark: Wort(e) hervorheben */
export function tapText(text, opts = {}) {
  const mark = opts.mark ? [].concat(opts.mark).map((x) => x.toLowerCase()) : [];
  return h(opts.tag || 'span', { class: 'tap-text ' + (opts.cls || ''), lang: 'es', onclick: (e) => {
    const w = e.target.closest?.('.w');
    if (!w) return;
    e.stopPropagation();
    wordDialog(w.textContent, opts.sentence || sentenceAround(text, Number(w.dataset.at)));
  } }, splitTokens(text).map(([t, at]) => (TOKEN.test(t) ? h('span', { class: 'w' + (mark.includes(t.toLowerCase()) ? ' hl' : ''), 'data-at': String(at) }, t) : t)));
}
function splitTokens(text) { let at = 0; return text.split(TOKEN).map((t) => { const r = [t, at]; at += t.length; return r; }); }
function sentenceAround(text, at) {
  const a = Math.max(text.lastIndexOf('. ', at), text.lastIndexOf('? ', at), text.lastIndexOf('! ', at));
  const m = text.slice(at).search(/[.!?…](\s|$)/);
  return text.slice(a < 0 ? 0 : a + 2, m < 0 ? text.length : at + m + 1).trim();
}

export async function wordDialog(word, sentence = '') {
  if (!ready()) { try { await loadDict(); } catch { return infoDialog(word, T('Das Wörterbuch konnte nicht geladen werden.', 'No se pudo cargar el diccionario.')); } }
  const r = lookup(word);
  const m = modal({
    title: h('span', { class: 'row-gap center' }, h('span', { lang: 'es' }, word), speakBtn(word)),
    body: h('div', { class: 'stack' }, r.entries.length ? r.entries.map((e) => entryView(e, r.forms.filter((f) => f.inf === e.lemma && e.pos === 'v'), sentence, () => m.close()))
      : h('p', { class: 'muted' }, /^[A-ZÁÉÍÓÚÑ]/.test(word) ? T('Nicht im Wörterbuch, vermutlich ein Name.', 'No está en el diccionario; será un nombre propio.') : T('Nicht im Wörterbuch.', 'No está en el diccionario.'))),
    buttons: [...(r.entries.length ? [] : [{ label: 'Wiktionary', onclick: () => openLink('https://es.wiktionary.org/wiki/' + encodeURIComponent(word.toLowerCase())) }]), { label: T('Schließen', 'Cerrar') }],
  });
}
export function entryView(e, forms = [], sentence = '', onLeave = () => {}) {
  const es = article(e) + e.lemma, B = settings.get('bridges');
  const save = h('button', { class: 'btn outline slim' });
  const draw = () => { const has = store.hasOwn(e.lemma); save.textContent = has ? T('✓ gemerkt', '✓ guardada') : T('Merken', 'Guardar'); };
  save.onclick = () => {
    if (store.hasOwn(e.lemma)) store.removeOwn(e.lemma); else store.addOwn(e.lemma, { es, de: short(e.de || e.en), ex: sentence });
    draw();
  };
  draw();
  const uniq = [...new Set(forms.map(formLabel))];
  return h('div', { class: 'entry' },
    h('div', { class: 'row-gap center' }, h('b', { class: 'grow big-ex', lang: 'es' }, es), h('span', { class: 'muted small' }, (POS[e.pos] || [e.pos, e.pos])[isEs() ? 1 : 0])),
    uniq.length ? h('div', { class: 'small primary-text' }, uniq.slice(0, 3).join(' · ')) : null,
    h('div', null, e.de ? short(e.de, 5) : h('span', null, short(e.en, 4), h('span', { class: 'muted small' }, ' (englisch)'))),
    h('div', { class: 'small muted' }, [['fr', e.fr], ['en', e.de ? e.en : ''], ['ru', e.ru]].filter(([l, x]) => x && B.includes(l)).map(([l, x]) => h('div', null, h('span', { class: 'lang-tag' }, l), ' ', short(x, 2)))),
    h('div', { class: 'row-gap' }, save, canConjugate(e) ? h('button', { class: 'btn text slim', onclick: () => { onLeave(); ctx.nav.push({ id: 'conj', inf: e.lemma }); } }, T('Formen', 'Formas')) : null));
}
export const short = (s, n = 3) => [...new Set((s || '').split(/[,;]\s*/))].slice(0, n).join(', ');

// ---------------------------------------------------------------- Eingabefeld mit spanischen Zeichen
export function spanishInput({ placeholder, onEnter, cls = '', multiline = false }) {
  const input = h(multiline ? 'textarea' : 'input', { class: 'answer ' + cls, lang: 'es', rows: 2, type: multiline ? undefined : 'text', placeholder: placeholder || T('Antwort', 'Respuesta'), autocomplete: 'off', spellcheck: false });
  for (const [k, v] of [['autocapitalize', 'off'], ['autocorrect', 'off'], ['enterkeyhint', 'done'], ['aria-label', placeholder || T('Antwort', 'Respuesta')]]) input.setAttribute(k, v);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); onEnter?.(); } });
  const put = (c) => { const a = input.selectionStart, b = input.selectionEnd; input.value = input.value.slice(0, a) + c + input.value.slice(b); input.focus(); input.setSelectionRange(a + 1, a + 1); };
  const keys = h('div', { class: 'keys' }, [...'áéíóúñü'].map((c) => h('button', { class: 'key', type: 'button', tabIndex: -1, onpointerdown: (e) => { e.preventDefault(); if (!input.disabled) put(c); } }, c)));
  return { input, keys, box: h('div', { class: 'col' }, input, keys) };
}

// ---------------------------------------------------------------- Rahmen
export function scaffold(opts, ...content) {
  const left = opts.onBack || ctx.nav.canBack() ? h('button', { class: 'icon-btn', 'aria-label': T('Zurück', 'Atrás'), onclick: opts.onBack || (() => ctx.nav.back()) }, '←') : null;
  return h('div', { class: 'page' },
    h('header', { class: 'topbar' }, left, h('h1', { class: 'title' }, opts.title || ''), h('div', { class: 'actions' }, opts.actions)),
    h('main', { class: 'content', id: 'content' }, ...content),
    opts.bottom ? h('div', { class: 'bottom' }, opts.bottom) : null);
}
export const LEVELS = { new: ['neu', 'nuevo'], gap: ['Lücke', 'laguna'], shaky: ['wacklig', 'inestable'], solid: ['solide', 'sólido'], secure: ['sicher', 'seguro'] };
export const badge = (lv) => h('span', { class: 'stage-badge ' + lv }, LEVELS[lv][isEs() ? 1 : 0]);
export const empty = (text) => h('p', { class: 'muted center-pad' }, text);
export const tabs = (options, value, onPick) => h('div', { class: 'seg tabs', role: 'tablist' }, options.map(([v, text]) => h('button', { class: 'seg-btn' + (v === value ? ' on' : ''), role: 'tab', 'aria-selected': String(v === value), onclick: () => onPick(v) }, text)));
export const ago = (t) => {
  const min = Math.round((Date.now() / 1000 - t) / 60);
  if (min < 60) return T(`vor ${Math.max(1, min)} Min.`, `hace ${Math.max(1, min)} min`);
  if (min < 1440) return T(`vor ${Math.round(min / 60)} Std.`, `hace ${Math.round(min / 60)} h`);
  return new Date(t * 1000).toLocaleDateString(isEs() ? 'es-ES' : 'de-DE', { day: 'numeric', month: 'long' });
};
export { say, stop };

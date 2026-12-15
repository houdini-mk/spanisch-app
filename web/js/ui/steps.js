// Die einzelnen Schritte einer Einheit. Jede Funktion bekommt (step, api) und liefert ein Element.
// api.next(): weiter; api.answer(ok, step): Ergebnis für die Zusammenfassung; api.again(step): später noch einmal stellen
import { h, shuffle, uniq } from '../util.js';
import { ctx, T } from '../ctx.js';
import { settings } from '../settings.js';
import { store } from '../core/state.js';
import { check, fold, norm, diffWords } from '../core/check.js';
import { TENSES, PERSONS, answers, conjugate, explain, formIndex } from '../core/conj.js';
import { newsTasks } from '../core/news.js';
import { loadDict, formLabel } from '../core/dict.js';
import { dailyNow } from '../core/content.js';
import { btn, md, tapText, spanishInput, speakBtn, say, linkBtn, ago } from './common.js';

const auto = (text) => { if (settings.get('autoplay')) say(text); };
const GAP = '  ';

/** Rahmen: Titel, Inhalt, Fußleiste */
function frame(title, body) {
  const foot = h('div', { class: 'step-bottom col' }), main = h('div', { class: 'step-body stack' }, body);
  return { el: h('div', { class: 'step' }, title ? h('div', { class: 'step-title' }, title) : null, main, foot), main, foot };
}
/** Weiter-Knopf setzen und in den Blick holen; Enter löst ihn aus, weil er den Fokus hat */
function nextBtn(f, api, label) {
  const b = btn(label || T('Weiter', 'Seguir'), () => api.next(), { cls: 'wide' });
  f.foot.replaceChildren(b);
  api.focus(b);
  b.focus({ preventScroll: true });
}
const feedback = (kind, head, ...rest) => h('div', { class: 'feedback ' + kind, role: 'status' }, h('b', null, head), rest);
const reveal = (el) => requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
/** Schweres zuerst: eine Aufgabe mit „Prüfen“ und „Weiß ich nicht“ */
const checkBar = (go, skip) => h('div', { class: 'row-gap' }, btn(T('Prüfen', 'Comprobar'), go, { cls: 'grow' }), skip ? btn(T('Weiß ich nicht', 'No lo sé'), skip, { kind: 'text' }) : null);

/** Auswahlknöpfe; onPick(ok, gewählt) */
export function choices(options, answer, onPick, view = (o) => o, lang = 'es') {
  const box = h('div', { class: 'options' });
  for (const o of options) {
    const b = h('button', { class: 'option', lang, onclick: () => {
      for (const c of box.children) { c.disabled = true; if (c.choice === answer) c.classList.add('correct'); }
      if (o !== answer) b.classList.add('wrong');
      onPick(o === answer, o);
    } }, view(o));
    b.choice = o;
    box.appendChild(b);
  }
  return box;
}
const withBlank = (q, fill, cls) => { const [a, b] = q.split('___'); return [a, h('span', { class: 'blank ' + (cls || '') }, fill || GAP), b]; };
const solution = (text) => h('div', { class: 'row-gap center' }, tapText(text, { tag: 'div', cls: 'grow' }), speakBtn(text));

// ---------------------------------------------------------------- Grammatik
function introStep(step, api) {
  const f = frame(T('Schwerpunkt heute', 'Tema de hoy'), topicLesson(ctx.data.topic.get(step.topic), true));
  nextBtn(f, api, T('Üben', 'Practicar'));
  return f.el;
}
/** Erklärung eines Themas; brief: nur zwei Beispiele */
export function topicLesson(t, brief = false) {
  const B = settings.get('bridges');
  const names = { fr: T('Französisch', 'Francés'), en: T('Englisch', 'Inglés'), ru: T('Russisch', 'Ruso'), de: T('Deutsch', 'Alemán') };
  return h('div', { class: 'stack' }, h('h2', null, t.title),
    h('div', { class: 'card col gtext' }, t.rules.map((r) => h('p', null, md(r)))),
    (brief ? t.examples.slice(0, 2) : t.examples).map(([es, de]) => h('div', { class: 'example' }, speakBtn(es),
      h('div', { class: 'grow' }, tapText(es, { tag: 'div', cls: 'medium' }), h('div', { class: 'muted small' }, de)))),
    (t.traps || []).map((x) => h('div', { class: 'tip-box' }, h('b', null, T('Falle: ', 'Ojo: ')), md(x))),
    (t.bridges || []).filter(([l]) => l === 'de' || B.includes(l)).map(([l, x]) => h('div', { class: 'bridge-box' }, h('b', null, names[l] + ': '), md(x))),
    (t.latam || []).map((x) => h('div', { class: 'latam-box' }, h('b', null, T('Lateinamerika: ', 'América Latina: ')), md(x))));
}

function grammarStep(step, api) {
  const i = step.item, t = ctx.data.topic.get(step.topic);
  const strict = step.topic === 'tildes';
  const HEAD = { c: T('Was passt?', '¿Qué va aquí?'), t: T('Ergänze', 'Completa'), f: T('Stimmt der Satz?', '¿Es correcta la frase?'), d: T('Übersetze', 'Traduce') };
  const f = frame(HEAD[i.k], null);
  let done = false, lock = () => {};

  function finish(ok, o = {}) {
    if (done) return;
    done = true;
    if (!step.repeat) { store.grammar(step.topic, i.id, ok); store.addActivity({ reviews: 1 }); api.answer(ok, step); }
    if (!ok && !step.test && !step.repeat) api.again({ ...step, repeat: true });
    auto(i.full);
    const fb = feedback(ok ? (o.soft ? 'neutral' : 'good') : 'bad', o.head || (ok ? T('Richtig', 'Correcto') : T('Nicht ganz', 'No exactamente')),
      o.view || solution(i.full),
      h('div', { class: 'small' }, md(i.why)),
      h('button', { class: 'link small', onclick: () => ctx.showTopic(step.topic) }, T('Regel nachlesen: ', 'Ver la regla: ') + t.title));
    f.main.append(fb);
    nextBtn(f, api);
    if (o.claim) f.foot.append(btn(T('Meine Antwort ist auch richtig', 'Mi respuesta también es correcta'), () => { o.claim(); api.next(); }, { kind: 'text' }));
    reveal(fb);
  }
  const skip = () => { lock(); finish(false, { head: T('So heißt es', 'Se dice así') }); };
  const typed = (opts, go) => {
    const inp = spanishInput({ ...opts, onEnter: go });
    lock = () => { inp.input.disabled = true; inp.keys.remove(); };
    return inp;
  };

  if (i.k === 'c') {
    const q = h('div', { class: 'question', lang: 'es' }, withBlank(i.q));
    const box = choices(shuffle(i.o), i.o[0], (ok, o) => { q.replaceChildren(...withBlank(i.q, o, ok ? 'ok' : 'bad')); finish(ok); });
    lock = () => { for (const c of box.children) c.disabled = true; };
    f.main.append(q, box);
    if (step.test) f.foot.append(btn(T('Weiß ich nicht', 'No lo sé'), skip, { kind: 'text' }));
  } else if (i.k === 't') {
    const hint = i.q.match(/\(([^)]*)\)\s*$/), text = hint ? i.q.slice(0, hint.index).trim() : i.q;
    const q = h('div', { class: 'question', lang: 'es' }, withBlank(text));
    const go = () => {
      const v = inp.input.value;
      if (!v.trim()) return inp.input.focus();
      const whole = check(v, [i.full]), r = whole !== 'no' ? whole : check(v, i.a); // ganzer Satz getippt: auch gut
      const ok = r === 'ok' || (r === 'accent' && !strict);
      lock();
      q.replaceChildren(...withBlank(text, v.trim(), ok ? 'ok' : 'bad'));
      finish(ok, { soft: r === 'accent', head: r === 'accent' ? (ok ? T('Richtig, aber achte auf den Akzent', 'Bien, pero cuidado con la tilde') : T('Hier kommt es auf den Akzent an', 'Aquí la tilde es lo importante')) : undefined });
    };
    const inp = typed({}, go);
    f.main.append(q, hint ? h('div', { class: 'hint' }, hint[1]) : '', inp.box);
    f.foot.append(checkBar(go, skip));
    api.focus(inp.input);
  } else if (i.k === 'f') {
    const fixed = () => h('div', null, h('s', { class: 'bad-text', lang: 'es' }, i.bad), ' → ', h('b', { lang: 'es' }, i.good || '∅'), solution(i.full));
    const q = h('div', { class: 'question', lang: 'es' }, i.bad ? i.q.replace(/\{([^>}]*)>[^}]*\}/, '$1') : i.q);
    const yes = T('Ja, stimmt', 'Sí, es correcta'), no = T('Nein, da ist ein Fehler', 'No, hay un error');
    const box = choices([yes, no], i.bad ? no : yes, (ok) => {
      // Fehler erkannt: noch verbessern lassen, sonst wäre Raten zu leicht
      if (ok && i.bad && i.good && i.good.length > 1) return correct();
      finish(ok, i.bad ? { view: fixed() } : {});
    }, undefined, settings.get('lang'));
    lock = () => { for (const c of box.children) c.disabled = true; };
    const correct = () => {
      const go = () => {
        const v = inp.input.value;
        if (!v.trim()) return inp.input.focus();
        const r = [check(v, [i.good]), check(v, [i.full])].find((x) => x !== 'no') || 'no';
        lock();
        finish(r === 'ok' || (r === 'accent' && !strict), { view: fixed(), soft: r === 'accent' });
      };
      const inp = typed({ placeholder: T('Wie muss es heißen?', '¿Cómo debe ser?') }, go);
      const [a, b] = i.q.split(/\{[^}]*\}/);
      q.replaceChildren(a, h('span', { class: 'blank bad' }, i.bad), b);
      box.replaceWith(inp.box);
      f.foot.replaceChildren(checkBar(go, skip));
      inp.input.focus();
    };
    f.main.append(q, box);
    if (step.test) f.foot.append(btn(T('Weiß ich nicht', 'No lo sé'), skip, { kind: 'text' }));
  } else {
    const m = i.q.match(/\s*\(([^)]*)\)\s*$/);
    const go = () => {
      const v = inp.input.value;
      if (!v.trim()) return inp.input.focus();
      const r = check(v, i.a, { typo: true });
      lock();
      // Unterschiede zur ähnlichsten Lösung hervorheben
      const hits = (a) => diffWords(v, a).filter((w) => w.ok).length / a.split(' ').length;
      const best = i.a.slice().sort((x, y) => hits(y) - hits(x))[0];
      finish(r !== 'no', {
        soft: r !== 'ok', head: r === 'accent' ? T('Richtig, aber achte auf die Akzente', 'Bien, pero cuidado con las tildes') : r === 'typo' ? T('Richtig, mit Tippfehler', 'Bien, con una errata') : undefined,
        view: r === 'ok' ? undefined : h('div', { class: 'row-gap center' }, h('div', { class: 'grow', lang: 'es' }, diffWords(v, best).map(({ w, ok }) => [ok ? w : h('mark', null, w), ' '])), speakBtn(i.full)),
        claim: r === 'no' && !step.repeat ? claim : null,
      });
    };
    const claim = () => {
      const s = store.state.skill[step.topic];
      s.ok++; s.r[s.r.length - 1] = 1;
      store.rate('g:' + step.topic, 3); store.rate('q:' + i.id, 3); store.save(['meta']);
      api.fix(step);
    };
    const inp = typed({ placeholder: T('Auf Spanisch', 'En español'), multiline: true }, go);
    f.main.append(h('div', { class: 'question', lang: 'de' }, m ? i.q.slice(0, m.index) : i.q), m ? h('div', { class: 'hint' }, m[1]) : '', inp.box);
    f.foot.append(checkBar(go, skip));
    api.focus(inp.input);
  }
  return f.el;
}

// ---------------------------------------------------------------- Vokabeln
function bridgeLine(w) {
  if (!w.br) return null;
  const B = settings.get('bridges');
  const ps = w.br.split(/;\s*/).filter((x) => !/^(fr|en|ru) /.test(x) || B.includes(x.slice(0, 2)));
  return ps.length ? h('div', { class: 'bridge-box small' }, ps.map((x) => h('div', null, /^(fr|en|ru) /.test(x) ? [h('span', { class: 'lang-tag' }, x.slice(0, 2)), x.slice(2)] : x))) : null;
}
const wordCard = (w) => h('div', { class: 'prompt-card' }, h('div', { class: 'prompt-es', lang: 'es' }, w.es), speakBtn(w.es), h('div', { class: 'prompt-meaning' }, w.de));
const exampleLine = (w) => (w.ex ? h('div', { class: 'example' }, speakBtn(w.ex), h('div', { class: 'grow' }, tapText(w.ex, { tag: 'div', mark: w.lemma }), w.exde ? h('div', { class: 'muted small' }, w.exde) : null)) : null);

function newWordStep(step, api) {
  const w = step.w, f = frame(T('Neues Wort', 'Palabra nueva'), [wordCard(w), exampleLine(w), bridgeLine(w)]);
  auto(w.es);
  nextBtn(f, api);
  f.foot.append(btn(T('Kenne ich schon gut', 'Ya la conozco bien'), () => { store.rate(w.key, 4); store.addActivity({ words: 1 }); api.drop(w); api.next(); }, { kind: 'text' }));
  return f.el;
}
const WORDS = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+/g;
/** Form des Wortes im Beispielsatz finden (für die Lücke) */
export function formIn(w) {
  if (!w.ex || !w.exde) return null;
  const lemma = (w.lemma || w.es).toLowerCase(), toks = w.ex.match(WORDS) || [];
  if (lemma.includes(' ')) { const at = w.ex.toLowerCase().indexOf(lemma); return at >= 0 ? w.ex.slice(at, at + lemma.length) : null; }
  const l = fold(lemma);
  const exact = toks.find((x) => [l, l + 's', l + 'es'].includes(fold(x)));
  if (exact) return exact;
  if (/([aei]r|ír)$/.test(lemma)) { try { const idx = formIndex([lemma]); return toks.find((x) => idx.has(x.toLowerCase())) || null; } catch { return null; } }
  return l.endsWith('o') ? toks.find((x) => ['a', 'as', 'os'].some((e) => fold(x) === l.slice(0, -1) + e)) || null : null;
}

function vocabStep(step, api) {
  const w = step.w, card = store.card(w.key), s = card?.s || 0;
  const f = frame(step.first ? T('Neue Wörter festigen', 'Fijar palabras nuevas') : T('Vokabeln', 'Vocabulario'), null);
  let done = false;
  const record = (rating) => {
    if (!step.repeat) { store.rate(w.key, rating); store.addActivity(step.first ? { words: 1 } : { reviews: 1 }); api.answer(rating > 1, step); }
    if (rating === 1 && !step.repeat) api.again({ ...step, repeat: true });
  };
  const finish = (rating, head) => {
    if (done) return;
    done = true;
    const ok = rating > 1;
    record(rating);
    const fb = feedback(ok ? (rating === 2 ? 'neutral' : 'good') : 'bad', head || (ok ? T('Richtig', 'Correcto') : T('Noch nicht', 'Todavía no')),
      h('div', { class: 'row-gap center' }, h('div', { class: 'grow' }, h('b', { lang: 'es', class: 'ink' }, w.es), ': ', w.de), speakBtn(w.es)));
    f.main.append(fb, ...[exampleLine(w), bridgeLine(w)].filter(Boolean));
    auto(w.ex && w.exde ? w.ex : w.es);
    nextBtn(f, api);
    reveal(fb);
  };

  if (!settings.get('typing') && !step.first) {
    // Umdrehen und selbst bewerten, abwechselnd in beide Richtungen
    const toEs = (card?.reps || 0) % 2 === 1;
    f.main.append(h('div', { class: 'prompt-card' }, h('div', { class: toEs ? 'prompt-meaning' : 'prompt-es', lang: toEs ? 'de' : 'es' }, toEs ? w.de : w.es), toEs ? null : speakBtn(w.es)));
    if (!toEs) auto(w.es);
    const open = btn(T('Aufdecken', 'Mostrar'), () => {
      f.main.replaceChildren(wordCard(w), exampleLine(w), bridgeLine(w));
      if (toEs) auto(w.es);
      f.foot.replaceChildren(h('div', { class: 'rate' }, [[1, T('Nicht gewusst', 'No')], [2, T('Schwer', 'Difícil')], [3, T('Gewusst', 'Bien')], [4, T('Leicht', 'Fácil')]]
        .map(([n, label]) => btn(label, () => { record(n); api.next(); }, { kind: n === 3 ? 'primary' : 'outline' }))));
    }, { cls: 'wide' });
    f.foot.append(open);
    api.focus(open);
    return f.el;
  }
  if (step.first || s < 2.4) {
    const same = ctx.data.words.filter((x) => x.es !== w.es && x.de !== w.de && (!w.theme || x.theme === w.theme));
    const opts = shuffle([w.es, ...uniq(shuffle(same).map((x) => x.es)).slice(0, 3)]);
    f.main.append(h('div', { class: 'prompt-card' }, h('div', { class: 'prompt-meaning' }, w.de)), choices(opts, w.es, (ok) => finish(ok ? 3 : 1)));
    return f.el;
  }
  const gap = formIn(w);
  const close = () => { inp.input.disabled = true; inp.keys.remove(); };
  const go = () => {
    const v = inp.input.value;
    if (!v.trim()) return inp.input.focus();
    const bare = w.es.replace(/^(el\/la|el|la|los|las) /, ''), art = w.es.slice(0, w.es.length - bare.length).trim();
    const r = check(v, gap ? [gap] : [w.es, bare], { typo: true });
    close();
    if (r === 'ok') return finish(3);
    if (r === 'accent') return finish(2, T('Richtig, aber achte auf den Akzent', 'Bien, pero cuidado con la tilde'));
    if (r === 'typo') return finish(2, T('Richtig, mit Tippfehler', 'Bien, con una errata'));
    if (gap && [w.lemma || bare, bare, w.es].some((x) => fold(x) === fold(v))) return finish(2, T(`Das Wort stimmt, im Satz steht „${gap}“`, `La palabra es correcta; en la frase va «${gap}»`));
    if (art && /^(el|la|los|las) /.test(norm(v)) && fold(v).replace(/^\S+ /, '') === fold(bare)) return finish(2, T(`Richtiges Wort, aber es heißt „${art}“`, `Palabra correcta, pero es «${art}»`));
    finish(1);
  };
  const inp = spanishInput({ onEnter: go });
  if (gap) {
    const at = w.ex.search(new RegExp(`(^|[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ])${gap}`)), from = w.ex.indexOf(gap, Math.max(0, at));
    f.main.append(h('div', { class: 'question', lang: 'es' }, w.ex.slice(0, from), h('span', { class: 'blank' }, GAP), w.ex.slice(from + gap.length)),
      h('div', { class: 'muted' }, w.exde), h('div', { class: 'hint' }, w.de));
  } else f.main.append(h('div', { class: 'prompt-card' }, h('div', { class: 'prompt-meaning' }, w.de)));
  f.main.append(inp.box);
  f.foot.append(checkBar(go, () => { close(); finish(1); }));
  api.focus(inp.input);
  return f.el;
}

// ---------------------------------------------------------------- Verbformen
const IMP_PERSONS = ['', 'tú', 'usted', '', 'vosotros', 'ustedes'];
export const personLabel = (tense, p) => (tense === 'imp' || tense === 'impneg' ? IMP_PERSONS[p] : PERSONS[p]);
export const formTable = (inf, tense, mark = -1) => h('div', { class: 'forms', lang: 'es' }, conjugate(inf)[tense].map((x, k) => (x ? h('div', { class: k === mark ? 'hl' : '' }, h('span', { class: 'muted small' }, personLabel(tense, k)), h('span', null, (tense === 'impneg' ? 'no ' : '') + x)) : null)));

function verbStep(step, api) {
  const { inf, tense, p } = step, sol = answers(inf, tense, p);
  const pre = tense === 'subj' ? 'que ' : tense === 'subjimp' ? 'si ' : '', no = tense === 'impneg' ? 'no ' : '';
  const close = () => { inp.input.disabled = true; inp.keys.remove(); };
  const go = () => {
    let v = norm(inp.input.value);
    if (!v) return inp.input.focus();
    v = v.replace(/^(que|si) /, '').replace(/^(yo|tú|él|ella|usted|nosotros|nosotras|vosotros|vosotras|ellos|ellas|ustedes) /, '');
    if (no) v = v.replace(/^no /, '');
    let r = check(v, sol), note = '';
    const other = formIndex([inf]).get(v)?.filter((x) => TENSES[x.tense]);
    if (r !== 'ok' && other?.length) { r = 'no'; note = T(`„${v}“ ist `, `«${v}» es `) + uniq(other.map(formLabel)).slice(0, 2).join(T(' oder ', ' o ')) + '.'; }
    close();
    end(r !== 'no', r === 'accent', note);
  };
  const end = (ok, soft, note) => {
    if (!step.repeat) { store.verb(step.key, tense, ok); store.addActivity({ reviews: 1 }); api.answer(ok, step); }
    if (!ok && !step.repeat) api.again({ ...step, repeat: true });
    const fb = feedback(ok ? (soft ? 'neutral' : 'good') : 'bad', soft ? T('Richtig, aber mit Akzent', 'Bien, pero con tilde') : ok ? T('Richtig', 'Correcto') : T('Es heißt', 'Se dice'),
      h('div', { class: 'big-ex ink', lang: 'es' }, no + sol.join(' / ')), note ? h('div', { class: 'small' }, note) : null, h('div', { class: 'small' }, explain(inf, tense, p)));
    f.main.append(fb, formTable(inf, tense, p));
    auto(no + sol[0]);
    nextBtn(f, api);
    reveal(fb);
  };
  const inp = spanishInput({ onEnter: go });
  const f = frame(T('Verbform', 'Forma verbal'), [
    h('div', { class: 'prompt-card' }, h('div', { class: 'prompt-es', lang: 'es' }, inf), step.de ? h('div', { class: 'small' }, step.de) : null,
      h('div', { class: 'tense-tag' }, TENSES[tense].de), h('div', { class: 'big-ex', lang: 'es' }, pre, h('b', null, personLabel(tense, p)), no ? ': no …' : ' …')), inp.box]);
  f.foot.append(checkBar(go, () => { close(); end(false); }));
  api.focus(inp.input);
  return f.el;
}

// ---------------------------------------------------------------- Presse
export function articleView(a, opts = {}) {
  return h('article', { class: 'stack' }, h('div', { class: 'small muted' }, [a.src, a.land, ago(a.t)].filter(Boolean).join(' · ')),
    opts.hideTitle ? null : tapText(a.title, { tag: 'h2', cls: 'news-title', sentence: a.title }),
    a.text.map((p) => tapText(p, { tag: 'p', cls: 'reading' })),
    a.lic ? h('div', { class: 'tiny muted' }, [a.by, a.src, a.lic].filter(Boolean).join(', ')) : null);
}
function newsStep(step, api) {
  const a = step.a, f = frame(T('Aus der Presse', 'De la prensa'), h('p', { class: 'muted' }, '…'));
  const finish = () => {
    store.markRead('n:' + a.id);
    nextBtn(f, api, T('Fertig', 'Listo'));
    f.foot.append(linkBtn(T('Ganzen Artikel beim Medium lesen', 'Leer el artículo completo'), a.url, 'text'));
  };
  const start = () => {
    const tasks = newsTasks(a, dailyNow()?.news || []);
    const intro = tasks[0]?.k === 'title' ? tasks.shift() : null;
    const extra = h('div', { class: 'stack' });
    const nextTask = () => {
      const t = tasks.shift();
      if (!t) return finish();
      const b = btn(T('Weiter', 'Seguir'), nextTask, { cls: 'wide' });
      const box = h('div', { class: 'card col' }, newsTask(t, (ok) => { api.answer(ok, step); if (tasks.length) { f.foot.replaceChildren(b); b.focus({ preventScroll: true }); } else finish(); reveal(box); }));
      extra.replaceChildren(box); f.foot.replaceChildren(); reveal(box);
    };
    const full = (msg) => {
      f.main.replaceChildren(msg, articleView(a), h('div', { class: 'small muted' }, T('Tippe auf ein Wort, um es nachzuschlagen.', 'Toca una palabra para consultarla.')), extra);
      const b = btn(tasks.length ? T('Zu den Aufgaben', 'A los ejercicios') : T('Weiter', 'Seguir'), nextTask, { cls: 'wide' });
      f.foot.replaceChildren(b);
      window.scrollTo(0, 0);
    };
    if (!intro) return full(null);
    f.main.replaceChildren(articleView(a, { hideTitle: true }), h('div', { class: 'medium' }, T('Welche Überschrift gehört dazu?', '¿Qué titular le corresponde?')),
      choices(intro.options, intro.answer, (ok) => {
        api.answer(ok, step);
        f.foot.replaceChildren(btn(T('Weiter', 'Seguir'), () => full(null), { cls: 'wide' }));
        f.foot.firstChild.focus({ preventScroll: true });
      }));
  };
  loadDict().then(start).catch(() => { f.main.replaceChildren(articleView(a)); finish(); });
  return f.el;
}
function newsTask(t, onDone) {
  const orig = (ok, x) => feedback(ok ? 'good' : 'neutral', ok ? T('Wie im Original', 'Como en el original') : T('Im Original steht: ', 'En el original: ') + t.answer, x ? h('div', { class: 'small' }, x) : null);
  if (t.k === 'verb') {
    const box = h('div', { class: 'stack' }), q = h('div', { class: 'reading', lang: 'es' }, withBlank(t.q));
    const go = () => {
      if (!inp.input.value.trim()) return;
      const ok = check(inp.input.value, [t.answer]) !== 'no';
      inp.input.disabled = true; inp.keys.remove(); b.remove();
      q.replaceChildren(...withBlank(t.q, t.answer, ok ? 'ok' : 'bad'));
      box.append(orig(ok, `${TENSES[t.tense].de}, ${PERSONS[t.p]}. ${explain(t.inf, t.tense, t.p)}`));
      onDone(ok);
    };
    const inp = spanishInput({ onEnter: go }), b = btn(T('Prüfen', 'Comprobar'), go);
    box.append(h('div', { class: 'medium' }, T('Welche Form steht hier?', '¿Qué forma va aquí?')), q, h('div', { class: 'hint' }, `${t.inf}, ${TENSES[t.tense].de}`), inp.box, b);
    return box;
  }
  if (t.k === 'tense') {
    const names = new Map(t.options);
    const box = h('div', { class: 'stack' }, h('div', { class: 'medium' }, T(`Welche Form ist „${t.word}“?`, `¿Qué forma es «${t.word}»?`)), tapText(t.s, { tag: 'div', cls: 'reading', mark: t.word }));
    box.append(choices([...names.keys()], t.answer, (ok) => { box.append(feedback(ok ? 'good' : 'bad', names.get(t.answer), h('div', { class: 'small' }, T('von ', 'de ') + t.inf))); onDone(ok); }, (v) => names.get(v)));
    return box;
  }
  const q = h('div', { class: 'reading', lang: 'es' }, withBlank(t.q));
  const box = h('div', { class: 'stack' }, h('div', { class: 'medium' }, T('Welche Präposition steht im Original?', '¿Qué preposición está en el original?')), q);
  box.append(choices(t.options, t.answer, (ok) => { q.replaceChildren(...withBlank(t.q, t.answer, ok ? 'ok' : 'bad')); box.append(orig(ok)); onDone(ok); }));
  return box;
}

export const STEPS = { intro: introStep, g: grammarStep, new: newWordStep, v: vocabStep, verb: verbStep, news: newsStep };
/** Höchstens so viele Sekunden zählen je Schritt als Lernzeit */
export const CAP = { intro: 120, g: 75, new: 40, v: 40, verb: 45, news: 360 };

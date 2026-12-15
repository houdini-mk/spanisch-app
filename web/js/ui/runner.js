// Ablauf einer Einheit mit Fortschrittsbalken und Zusammenfassung.
import { h } from '../util.js';
import { ctx, T } from '../ctx.js';
import { store } from '../core/state.js';
import { settings } from '../settings.js';
import { STEPS, CAP } from './steps.js';
import { scaffold, modal, btn, progress, badge, stop } from './common.js';

export function runner(s) {
  const steps = s.steps.slice();
  const res = { ok: 0, n: 0, topics: new Map(), verbs: [0, 0], wrongWords: new Map() };
  let i = -1, began = 0, focusEl = null, finished = false;
  const bar = h('div', null), host = h('div', { class: 'run' });

  const clock = () => {
    if (i < 0 || i >= steps.length || finished) return;
    const sec = Math.min(CAP[steps[i].t] || 60, (Date.now() - began) / 1000);
    if (sec >= 1) store.addActivity({ seconds: sec });
  };
  const api = {
    next() {
      clock(); stop();
      i++; began = Date.now(); focusEl = null;
      if (i >= steps.length) {
        finished = true;
        s.onEnd?.(res);
        ctx.nav.replace({ id: 'summary', res, kind: s.kind, title: s.title, again: s.again });
        return;
      }
      bar.replaceChildren(progress(i / steps.length));
      host.replaceChildren(STEPS[steps[i].t](steps[i], api));
      window.scrollTo(0, 0);
      focusEl?.focus({ preventScroll: true });
    },
    answer(ok, step) {
      res.n++; if (ok) res.ok++;
      if (step.t === 'g') { const t = res.topics.get(step.topic) || [0, 0]; res.topics.set(step.topic, [t[0] + (ok ? 1 : 0), t[1] + 1]); }
      if (step.t === 'verb') { if (ok) res.verbs[0]++; res.verbs[1]++; }
      if (step.t === 'v' && !ok) res.wrongWords.set(step.w.key, step.w);
    },
    /** Selbst als richtig gewertet: Zählung berichtigen und Wiederholung streichen */
    fix(step) {
      res.ok++;
      const t = res.topics.get(step.topic); if (t) t[0]++;
      const k = steps.findIndex((x, j) => j > i && x.repeat && x.item === step.item);
      if (k > 0) steps.splice(k, 1);
    },
    /** Falsches kommt nach ein paar anderen Aufgaben noch einmal, aber vor dem Artikel */
    again(step) {
      let at = Math.min(steps.length, i + 5);
      while (at > i + 1 && steps[at - 1].t === 'news') at--;
      steps.splice(at, 0, step);
    },
    drop(w) { for (let j = steps.length - 1; j > i; j--) if (steps[j].t === 'v' && steps[j].w === w) steps.splice(j, 1); },
    focus(el) { focusEl = el; },
  };
  s.dispose = () => { clock(); finished = true; stop(); };
  s.guard = () => {
    if (document.querySelector('.modal-back')) return;
    modal({ title: T('Einheit beenden?', '¿Terminar la sesión?'), body: h('p', null, T('Alles bisher Beantwortete ist gespeichert.', 'Todo lo respondido está guardado.')),
      buttons: [{ label: T('Weiterlernen', 'Seguir') }, { label: T('Beenden', 'Terminar'), kind: 'primary', onclick: () => { s.guard = null; s.onEnd?.(res); ctx.nav.back(); } }] });
  };
  const page = scaffold({ title: s.title, onBack: () => s.guard() }, bar, host);
  queueMicrotask(() => api.next());
  return page;
}

export function summary(s) {
  const r = s.res, goal = settings.get('minutes'), min = Math.round(store.today().seconds / 60), place = s.kind === 'place';
  const topics = [...r.topics].map(([id, [ok, n]]) => ({ t: ctx.data.topic.get(id), ok, n })).sort((a, b) => a.ok / a.n - b.ok / b.n);
  return scaffold({ title: s.title, onBack: () => ctx.nav.goHome(), bottom: h('div', { class: 'row-gap' },
    s.again ? btn(T('Noch eine Runde', 'Otra ronda'), () => s.again(), { kind: 'outline', cls: 'grow' }) : null, btn(T('Fertig', 'Listo'), () => ctx.nav.goHome(), { cls: 'grow' })) },
  h('div', { class: 'stack' },
    h('div', { class: 'card col center-text' },
      h('h2', null, place ? T('Deine Grammatik auf einen Blick', 'Tu gramática de un vistazo') : r.n ? T(`${r.ok} von ${r.n} richtig`, `${r.ok} de ${r.n} correctas`) : T('Geschafft', 'Hecho')),
      place ? h('p', { class: 'muted' }, T('Geschätzt aus je einer Aufgabe. Mit jeder Einheit wird das Bild genauer, und Lücken kommen zuerst dran.', 'Estimación a partir de una pregunta por tema. Se afina con cada sesión; primero se trabajan las lagunas.'))
        : [h('div', { class: 'muted' }, T(`Heute ${min} von ${goal} Minuten`, `Hoy ${min} de ${goal} minutos`)), h('div', { style: { width: '100%' } }, progress(min / goal))]),
    topics.length ? h('div', { class: 'card col' }, h('div', { class: 'card-title' }, T('Grammatik', 'Gramática')), h('div', { class: 'list' },
      topics.map(({ t, ok, n }) => h('button', { class: 'row-item', onclick: () => ctx.nav.push({ id: 'topic', topic: t.id }) }, h('span', { class: 'grow' }, t.title), place ? null : h('span', { class: 'muted small' }, `${ok}/${n}`), badge(store.level(t.id)))))) : null,
    r.verbs[1] ? h('div', { class: 'card' }, h('span', { class: 'grow' }, T('Verbformen', 'Formas verbales')), h('b', null, `${r.verbs[0]}/${r.verbs[1]}`)) : null,
    r.wrongWords.size ? h('div', { class: 'card col' }, h('div', { class: 'card-title' }, T('Diese Wörter kommen wieder', 'Estas palabras volverán')),
      h('div', { class: 'list' }, [...r.wrongWords.values()].map((w) => h('div', { class: 'row-item' }, h('b', { class: 'grow', lang: 'es' }, w.es), h('span', { class: 'muted' }, w.de))))) : null));
}

// Startseite, Grammatik, Verbformen, Vokabeln, Nachschlagen, Fortschritt.
import { h, shuffle } from '../util.js';
import { ctx, T, isEs } from '../ctx.js';
import { settings } from '../settings.js';
import { store, dayKey, accuracy } from '../core/state.js';
import { GROUPS, GROUPS_ES, loadDaily, dailyNow } from '../core/content.js';
import { dailyPlan, dailySteps, ranked, topicBlock, pickItems, mixed, verbBlock, verbTask, newWords, dueWords, placementSteps, TRAIN } from '../core/plan.js';
import { TENSES, VERBS, conjugate } from '../core/conj.js';
import { loadDict, search } from '../core/dict.js';
import { scaffold, btn, progress, badge, tabs, modal, entryView, speakBtn, empty, infoDialog } from './common.js';
import { topicLesson, formTable } from './steps.js';

const open = (id, extra) => () => ctx.nav.push({ id, ...extra });
/** Einheit starten; von einer Zusammenfassung aus ersetzt sie diese */
export function run(title, steps, opts = {}) {
  if (!steps.length) return infoDialog(title, T('Hier gibt es gerade nichts zu üben.', 'Ahora no hay nada que practicar aquí.'));
  const s = { id: 'runner', title, steps, ...opts };
  if (ctx.nav.top().id === 'summary') ctx.nav.replace(s); else ctx.nav.push(s);
}

// ---------------------------------------------------------------- Startseite
export async function startDaily() {
  const daily = settings.get('minutes') >= 10 ? await Promise.race([loadDaily().catch(() => null), new Promise((r) => setTimeout(() => r(null), 4000))]) : null;
  run(T('Heute', 'Hoy'), dailySteps(ctx.data, dailyPlan(ctx.data, daily)), { kind: 'daily', again: startDaily });
}
const startPlacement = () => run(T('Einstufung', 'Prueba de nivel'), placementSteps(ctx.data), { kind: 'place', onEnd: (r) => { if (r.n >= 10) store.setPlaced(); } });

const tile = (icon, title, sub, to, cls) => h('button', { class: 'mode-card ' + cls, onclick: to }, h('span', { class: 'mode-icon', 'aria-hidden': 'true' }, icon), h('span', { class: 'grow' }, h('span', { class: 'mode-title' }, title), h('span', { class: 'small dim block' }, sub)));

export function home() {
  const plan = dailyPlan(ctx.data, dailyNow()), today = store.today(), goal = settings.get('minutes'), min = Math.round(today.seconds / 60);
  const { current } = store.streak(), started = Object.keys(store.state.skill).length > 0;
  const line = (n, text) => (n ? h('li', null, text) : null);
  const place = !store.state.place && !started;
  const hero = h('section', { class: 'course-card' },
    h('div', { class: 'row-gap center' }, h('div', { class: 'grow course-next' }, min >= goal ? T('Tagesziel erreicht', 'Objetivo cumplido') : T('Heute', 'Hoy')), h('div', { class: 'small' }, current > 1 ? T(`${current} Tage in Folge`, `${current} días seguidos`) : '')),
    h('ul', { class: 'plan-list' },
      line(plan.reviews.length, T(`${plan.reviews.length} Vokabeln wiederholen`, `Repasar ${plan.reviews.length} palabras`)),
      line(plan.words.length, T(`${plan.words.length} neue Wörter`, `${plan.words.length} palabras nuevas`)),
      h('li', null, T('Schwerpunkt: ', 'Tema: '), h('b', null, plan.focus.title)),
      h('li', null, T(`${plan.verbCount} Verbformen`, `${plan.verbCount} formas verbales`)),
      goal >= 10 ? h('li', null, T('ein Artikel von heute', 'un artículo de hoy')) : null),
    h('div', { class: 'small' }, T(`${min} von ${goal} Minuten`, `${min} de ${goal} minutos`)), progress(min / goal, 'light'),
    h('button', { class: 'btn invert wide', onclick: startDaily }, min >= goal ? T('Zusatzrunde', 'Ronda extra') : min > 0 ? T('Weiterlernen', 'Seguir') : T('Loslegen', 'Empezar')));

  const weak = ranked(ctx.data.topics.filter((t) => ['gap', 'shaky'].includes(store.level(t.id)))).slice(0, 3);
  const news = h('div', { class: 'list' });
  const drawNews = (d) => {
    if (!d) return news.replaceChildren(empty(T('Nachrichten sind gerade nicht erreichbar.', 'Las noticias no están disponibles.')));
    const seen = new Set();
    const list = d.news.filter((n) => !store.isRead('n:' + n.id) && n.text.join('').length > 60 && !seen.has(n.topic) && seen.add(n.topic)).slice(0, 4);
    news.replaceChildren(...list.map((n) => h('button', { class: 'row-item', onclick: open('article', { a: n }) }, h('span', { class: 'grow' }, h('span', { class: 'medium block', lang: 'es' }, n.title), h('span', { class: 'small muted' }, [n.src, n.land].filter(Boolean).join(' · '))))));
  };
  if (dailyNow()) drawNews(dailyNow()); else loadDaily().then(drawNews).catch(() => drawNews(null));

  return scaffold({ title: 'Español', actions: [
    h('button', { class: 'icon-btn', 'aria-label': T('Nachschlagen', 'Diccionario'), title: T('Nachschlagen', 'Diccionario'), onclick: open('lookup') }, '🔍'),
    h('button', { class: 'icon-btn', 'aria-label': T('Fortschritt', 'Progreso'), title: T('Fortschritt', 'Progreso'), onclick: open('progress') }, '📈'),
    h('button', { class: 'icon-btn', 'aria-label': T('Einstellungen', 'Ajustes'), title: T('Einstellungen', 'Ajustes'), onclick: open('settings') }, '⚙')] },
  h('div', { class: 'stack' },
    place ? h('div', { class: 'card col accent' }, h('div', { class: 'card-title' }, T('Wo hakt deine Grammatik?', '¿Dónde flaquea tu gramática?')),
      h('p', null, T(`${ctx.data.topics.length} kurze Aufgaben, etwa 10 Minuten. Danach weiß die App, womit sie anfangen soll. Du kannst jederzeit abbrechen.`, `${ctx.data.topics.length} preguntas cortas, unos 10 minutos. Así la aplicación sabrá por dónde empezar. Puedes parar cuando quieras.`)),
      btn(T('Einstufung starten', 'Empezar la prueba'), startPlacement)) : null,
    hero,
    weak.length ? h('div', { class: 'card col' }, h('div', { class: 'card-title' }, T('Daran arbeitest du gerade', 'En esto estás trabajando')), h('div', { class: 'list' }, weak.map(topicRow))) : null,
    h('div', { class: 'card col' }, h('div', { class: 'row-gap center' }, h('div', { class: 'card-title grow' }, T('Aktuell', 'Actualidad')), h('button', { class: 'link', onclick: open('read') }, T('Alle', 'Todas'))), news),
    h('div', { class: 'grid2' },
      tile('✎', T('Grammatik', 'Gramática'), T('41 Themen, nach Schwäche sortiert', '41 temas, ordenados por necesidad'), open('grammar'), 'lang'),
      tile('-ar', T('Verbformen', 'Formas verbales'), T('Zeiten und unregelmäßige Verben', 'Tiempos y verbos irregulares'), open('verbs'), 'lang'),
      tile('ñ', T('Vokabeln', 'Vocabulario'), T(`${plan.dueTotal} fällig`, `${plan.dueTotal} pendientes`), open('vocab'), 'lang'),
      tile('¶', T('Lesen', 'Lectura'), T('Presse von heute und eigene Texte', 'Prensa de hoy y textos propios'), open('read'), 'script'),
      tile('▶', T('Sehen und hören', 'Vídeo y audio'), T('Videos mit Aufgaben, Podcasts', 'Vídeos con ejercicios, pódcast'), open('media'), 'script'),
      tile('♞', T('Schach', 'Ajedrez'), T('Partien und die Aufgabe des Tages', 'Partidas y el problema del día'), open('chess'), 'script'),
      tile('⇄', T('Brücken', 'Puentes'), T('Französisch, Englisch, Russisch', 'Francés, inglés, ruso'), open('bridges'), 'collect'),
      tile('abc', T('Nachschlagen', 'Diccionario'), T('16 000 Wörter, alle Verbformen', '16 000 palabras, todas las formas'), open('lookup'), 'collect'))));
}

// ---------------------------------------------------------------- Grammatik
const topicRow = (t) => h('button', { class: 'row-item', onclick: open('topic', { topic: t.id }) }, h('span', { class: 'grow' }, t.title), h('span', { class: 'tiny muted' }, t.level), badge(store.level(t.id)));
export function grammarScreen(s) {
  s.tab ||= 'need';
  const pick = (v) => { s.tab = v; ctx.nav.refresh(); };
  const list = s.tab === 'need' ? [h('div', { class: 'card col' }, h('div', { class: 'list' }, ranked(ctx.data.topics).map(topicRow)))]
    : GROUPS.map((g) => [g, ctx.data.topics.filter((t) => t.group === g)]).filter(([, l]) => l.length).map(([g, l]) => h('div', { class: 'card col' }, h('div', { class: 'card-title' }, isEs() ? GROUPS_ES[g] : g), h('div', { class: 'list' }, l.map(topicRow))));
  const mix = () => run(T('Gemischt', 'Mezcla'), mixed(ctx.data, 10), { kind: 'grammar', again: mix });
  return scaffold({ title: T('Grammatik', 'Gramática') }, h('div', { class: 'stack' },
    h('div', { class: 'row-gap wrap' }, btn(T('Schwächstes Thema üben', 'Practicar el tema más flojo'), () => practiceTopic(ranked(ctx.data.topics)[0].id)), btn(T('Gemischt wiederholen', 'Repaso mixto'), mix, { kind: 'outline', disabled: !Object.keys(store.state.skill).length })),
    tabs([['need', T('Nach Bedarf', 'Por necesidad')], ['group', T('Nach Gebiet', 'Por área')]], s.tab, pick), list,
    btn(store.state.place ? T('Einstufung wiederholen', 'Repetir la prueba de nivel') : T('Einstufung machen', 'Hacer la prueba de nivel'), startPlacement, { kind: 'text' })));
}
export function practiceTopic(id, intro = true) {
  const t = ctx.data.topic.get(id);
  run(t.title, topicBlock(t, 10, intro && store.mastery(id) === null), { kind: 'grammar', again: () => practiceTopic(id, false) });
}
export function topicScreen(s) {
  const t = ctx.data.topic.get(s.topic), sk = store.state.skill[t.id];
  const write = () => run(t.title, pickItems(t, 10, ['t', 'd']), { kind: 'grammar', again: write });
  return scaffold({ title: T('Grammatik', 'Gramática'), actions: badge(store.level(t.id)), bottom: h('div', { class: 'row-gap' }, btn(T('Nur schreiben', 'Solo escribir'), write, { kind: 'outline', cls: 'grow' }), btn(T('Üben', 'Practicar'), () => practiceTopic(t.id, false), { cls: 'grow' })) },
    topicLesson(t), sk ? h('p', { class: 'small muted', style: { marginTop: '12px' } }, T(`Bisher ${sk.ok} von ${sk.n} Aufgaben richtig.`, `Hasta ahora ${sk.ok} de ${sk.n} correctas.`)) : null);
}
/** Regel in einem Fenster zeigen, ohne die Einheit zu verlassen */
export const showTopic = (id) => modal({ title: null, body: topicLesson(ctx.data.topic.get(id)), buttons: [{ label: T('Zurück zur Aufgabe', 'Volver al ejercicio'), kind: 'primary' }] });

// ---------------------------------------------------------------- Verbformen
export function verbsScreen(s) {
  s.sel ||= new Set();
  const start = (tenses) => { const go = () => run(T('Verbformen', 'Formas verbales'), verbBlock(12, tenses), { kind: 'verbs', again: go }); go(); };
  return scaffold({ title: T('Verbformen', 'Formas verbales'), bottom: btn(s.sel.size ? T(`${s.sel.size} Zeiten üben`, `Practicar ${s.sel.size} tiempos`) : T('Alles gemischt üben', 'Practicar todo mezclado'), () => start(s.sel.size ? [...s.sel] : null), { cls: 'wide' }) },
    h('div', { class: 'stack' }, h('p', { class: 'muted' }, T('Wähle Zeiten aus oder lass die App mischen. Was du falsch bildest, kommt an den nächsten Tagen wieder.', 'Elige tiempos o deja que la aplicación mezcle. Lo que falles volverá en los próximos días.')),
      h('div', { class: 'card col' }, h('div', { class: 'list' }, TRAIN.map((t) => {
        const st = store.state.verbs[t], a = accuracy(st?.r);
        const example = { pres: 'tengo', imperf: 'tenía', indef: 'tuve', perf: 'he tenido', plus: 'había tenido', fut: 'tendré', cond: 'tendría', subj: 'que tenga', subjimp: 'si tuviera', imp: '¡ten!', impneg: '¡no tengas!' }[t];
        return h('button', { class: 'row-item' + (s.sel.has(t) ? ' sel' : ''), 'aria-pressed': String(s.sel.has(t)), onclick: () => { if (s.sel.has(t)) s.sel.delete(t); else s.sel.add(t); const y = window.scrollY; ctx.nav.refresh(); window.scrollTo(0, y); } },
          h('span', { class: 'check', 'aria-hidden': 'true' }, s.sel.has(t) ? '✓' : ''), h('span', { class: 'grow' }, h('span', { class: 'medium block' }, TENSES[t].de), h('span', { class: 'small muted', lang: 'es' }, example)),
          h('span', { class: 'small muted' }, a === null ? T('neu', 'nuevo') : Math.round((st.r.reduce((x, y) => x + y, 0) / st.r.length) * 100) + ' %'));
      }))),
      h('div', { class: 'card col' }, h('div', { class: 'card-title' }, T('Ein Verb nachschlagen', 'Consultar un verbo')), h('div', { class: 'chips' }, ['ser', 'ir', 'tener', 'hacer', 'decir', 'poder', 'poner', 'venir', 'saber', 'dormir', 'pedir', 'conducir'].map((v) => h('button', { class: 'chip', lang: 'es', onclick: open('conj', { inf: v }) }, v))), btn(T('Anderes Verb suchen', 'Buscar otro verbo'), open('lookup'), { kind: 'text' }))));
}
export function conjScreen(s) {
  const c = conjugate(s.inf), de = VERBS.find((v) => v.inf === s.inf)?.de;
  const go = () => run(s.inf, shuffle(TRAIN).slice(0, 10).map((t) => verbTask(t, s.inf)), { kind: 'verbs', again: go });
  return scaffold({ title: s.inf, actions: speakBtn(s.inf), bottom: btn(T('Dieses Verb üben', 'Practicar este verbo'), go, { cls: 'wide' }) }, h('div', { class: 'stack' },
    h('div', { class: 'muted' }, [de, `Gerundio: ${c.ger}`, `Participio: ${c.part}`].filter(Boolean).join(' · ')),
    h('div', { class: 'grid2' }, Object.keys(TENSES).map((t) => h('div', { class: 'card col' }, h('div', { class: 'card-title' }, TENSES[t].de), h('div', { class: 'tiny muted' }, TENSES[t].hint), formTable(s.inf, t))))));
}

// ---------------------------------------------------------------- Vokabeln
const STAGE = { new: ['neu', 'nueva'], learning: ['lerne ich', 'en curso'], solid: ['sitzt', 'sólida'], secure: ['sicher', 'segura'] };
const wordRow = (w, del) => h('div', { class: 'row-item' }, speakBtn(w.es), h('span', { class: 'grow' }, h('b', { class: 'block', lang: 'es' }, w.es), h('span', { class: 'small muted' }, w.de)),
  h('span', { class: 'stage-badge ' + store.stageOf(w.key) }, STAGE[store.stageOf(w.key)][isEs() ? 1 : 0]), del ? h('button', { class: 'icon-btn', 'aria-label': T('Entfernen', 'Quitar'), onclick: del }, '✕') : null);
export function vocabScreen() {
  const due = dueWords(ctx.data), own = store.ownWords();
  const review = () => run(T('Vokabeln', 'Vocabulario'), dueWords(ctx.data).slice(0, 25).map((w) => ({ t: 'v', w })), { kind: 'vocab', again: review });
  const learn = () => learnWords(newWords(ctx.data, 6), learn);
  return scaffold({ title: T('Vokabeln', 'Vocabulario') }, h('div', { class: 'stack' },
    h('div', { class: 'card col accent' }, h('div', { class: 'card-title' }, due.length ? T(`${due.length} Wörter sind fällig`, `${due.length} palabras pendientes`) : T('Für heute ist alles wiederholt', 'Todo repasado por hoy')),
      h('div', { class: 'row-gap wrap' }, btn(T('Wiederholen', 'Repasar'), review, { disabled: !due.length }), btn(T('6 neue Wörter', '6 palabras nuevas'), learn, { kind: 'outline' }))),
    h('button', { class: 'card clickable', onclick: open('words', { theme: 'own' }) }, h('span', { class: 'grow' }, h('span', { class: 'card-title block' }, T('Meine gemerkten Wörter', 'Mis palabras guardadas')), h('span', { class: 'small muted' }, T('Beim Lesen auf ein Wort tippen und „Merken“ wählen.', 'Toca una palabra al leer y elige «Guardar».'))), h('b', null, String(own.length))),
    h('div', { class: 'grid2' }, ctx.data.themes.map(([id, title]) => {
      const ws = ctx.data.words.filter((w) => w.theme === id), n = ws.filter((w) => store.card(w.key)).length;
      return h('button', { class: 'card col clickable', onclick: open('words', { theme: id }) }, h('div', { class: 'row-gap center' }, h('span', { class: 'card-title grow' }, title), h('span', { class: 'small muted' }, `${n}/${ws.length}`)), progress(n / ws.length));
    }))));
}
function learnWords(list, again) { run(T('Neue Wörter', 'Palabras nuevas'), [...list.map((w) => ({ t: 'new', w })), ...shuffle(list).map((w) => ({ t: 'v', w, first: true }))], { kind: 'vocab', again }); }
export function wordsScreen(s) {
  const own = s.theme === 'own', list = own ? store.ownWords() : ctx.data.words.filter((w) => w.theme === s.theme);
  const learn = () => { const l = (own ? store.ownWords() : list).filter((w) => !store.card(w.key)).slice(0, 6); learnWords(l.length ? l : shuffle(list).slice(0, 6), learn); };
  const practice = () => run(T('Vokabeln', 'Vocabulario'), shuffle(list.filter((w) => store.card(w.key))).slice(0, 15).map((w) => ({ t: 'v', w })), { kind: 'vocab', again: practice });
  return scaffold({ title: own ? T('Gemerkte Wörter', 'Palabras guardadas') : ctx.data.themeName.get(s.theme), bottom: list.length ? h('div', { class: 'row-gap' }, btn(T('Üben', 'Practicar'), practice, { kind: 'outline', cls: 'grow' }), btn(T('Neue lernen', 'Aprender nuevas'), learn, { cls: 'grow' })) : null },
    list.length ? h('div', { class: 'list' }, list.map((w) => wordRow(w, own ? () => { store.removeOwn(w.id); ctx.nav.refresh(); } : null))) : empty(T('Noch nichts gemerkt. Tippe beim Lesen auf ein Wort und wähle „Merken“.', 'Aún no hay palabras. Toca una palabra al leer y elige «Guardar».')));
}

// ---------------------------------------------------------------- Nachschlagen
export function lookupScreen(s) {
  const out = h('div', { class: 'stack' });
  const draw = () => {
    const r = search(s.q || '');
    out.replaceChildren(...(r.length ? r.map((e) => h('div', { class: 'card col' }, entryView(e))) : [empty((s.q || '').length > 1 ? T('Nichts gefunden.', 'No hay resultados.') : T('Spanisch oder Deutsch eingeben.', 'Escribe en español o en alemán.'))]));
  };
  let timer;
  const input = h('input', { class: 'search', type: 'search', value: s.q || '', placeholder: T('Wort suchen', 'Buscar palabra'), 'aria-label': T('Wort suchen', 'Buscar palabra'), oninput: (e) => { s.q = e.target.value; clearTimeout(timer); timer = setTimeout(draw, 180); } });
  loadDict().then(draw).catch(() => out.replaceChildren(empty(T('Das Wörterbuch konnte nicht geladen werden.', 'No se pudo cargar el diccionario.'))));
  setTimeout(() => input.focus({ preventScroll: true }), 50);
  return scaffold({ title: T('Nachschlagen', 'Diccionario') }, h('div', { class: 'stack' }, h('div', { class: 'row-gap' }, input), out));
}

// ---------------------------------------------------------------- Fortschritt
export function progressScreen() {
  const { total, current } = store.streak(), topics = ctx.data.topics;
  const count = (lv) => topics.filter((t) => store.level(t.id) === lv).length;
  const words = Object.keys(store.state.cards).filter((k) => /^[vo]:/.test(k)), firm = words.filter((k) => ['solid', 'secure'].includes(store.stageOf(k))).length;
  const sec = Object.values(store.state.days).reduce((a, d) => a + (d.seconds || 0), 0);
  const heat = h('div', { class: 'heatmap', role: 'img', 'aria-label': T('Lerntage der letzten 16 Wochen', 'Días de estudio de las últimas 16 semanas') });
  const d = new Date(); d.setHours(12); d.setDate(d.getDate() - 7 * 15 - ((d.getDay() + 6) % 7));
  const goal = settings.get('minutes') * 60;
  for (const end = Date.now() + 1; d.getTime() <= end + 43200000 && dayKey(d.getTime()) <= dayKey(); d.setDate(d.getDate() + 1)) {
    const x = store.state.days[dayKey(d.getTime())]?.seconds || 0;
    heat.append(h('div', { class: 'heat' + (x ? (x >= goal ? ' l3' : x >= goal / 2 ? ' l2' : ' l1') : ''), title: `${d.toLocaleDateString(isEs() ? 'es-ES' : 'de-DE')}: ${Math.round(x / 60)} min` }));
  }
  const stat = (n, label) => h('div', { class: 'stat' }, h('b', null, String(n)), h('span', null, label));
  const dist = [['secure', count('secure')], ['solid', count('solid')], ['shaky', count('shaky')], ['gap', count('gap')], ['new', count('new')]];
  return scaffold({ title: T('Fortschritt', 'Progreso') }, h('div', { class: 'stack' },
    h('div', { class: 'grid3' }, stat(current, T('Tage in Folge', 'días seguidos')), stat(total, T('Lerntage', 'días de estudio')), stat(Math.round(sec / 360) / 10 + ' h', T('gelernt', 'de estudio'))),
    h('div', { class: 'card col' }, h('div', { class: 'card-title' }, T('Letzte 16 Wochen', 'Últimas 16 semanas')), heat, h('div', { class: 'tiny muted center-text' }, T('Zwei freie Tage unterbrechen die Serie nicht.', 'Dos días libres no rompen la racha.'))),
    h('div', { class: 'card col' }, h('div', { class: 'card-title' }, T('Grammatik', 'Gramática')), h('div', { class: 'dist' }, dist.filter(([, n]) => n).map(([lv, n]) => h('div', { class: 'dist-part ' + lv, style: { flexGrow: n } }, String(n)))),
      h('div', { class: 'chips' }, dist.filter(([, n]) => n).map(([lv]) => badge(lv))), btn(T('Alle Themen', 'Todos los temas'), open('grammar'), { kind: 'text' })),
    h('div', { class: 'card col' }, h('div', { class: 'card-title' }, T('Verbformen', 'Formas verbales')), TRAIN.map((t) => { const r = store.state.verbs[t]?.r; const a = r ? r.reduce((x, y) => x + y, 0) / r.length : 0; return h('div', { class: 'meter' }, h('div', { class: 'row-gap small' }, h('span', { class: 'grow' }, TENSES[t].de), h('span', { class: 'muted' }, r ? Math.round(a * 100) + ' %' : T('neu', 'nuevo'))), progress(a, 'thin')); })),
    h('div', { class: 'card' }, h('span', { class: 'grow' }, T('Wörter im Training', 'Palabras en estudio')), h('span', { class: 'muted small' }, T(`${firm} sitzen`, `${firm} sólidas`)), h('b', null, String(words.length)))));
}

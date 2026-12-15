// Lesen (Presse, eigene Texte), Videos und Podcasts, Schach, Brücken.
import { h, shuffle, uniq } from '../util.js';
import { ctx, T, isEs } from '../ctx.js';
import { settings } from '../settings.js';
import { store } from '../core/state.js';
import { NEWS_TOPICS, loadDaily } from '../core/content.js';
import { loadDict } from '../core/dict.js';
import { playText, stop } from '../audio.js';
import { isApp } from '../platform.js';
import { scaffold, btn, tabs, tapText, linkBtn, empty, ago, openLink, modal, speakBtn } from './common.js';
import { articleView, choices } from './steps.js';
import { run } from './screens.js';

const open = (id, extra) => () => ctx.nav.push({ id, ...extra });
const done = (key) => (store.isRead(key) ? h('span', { class: 'stage-badge secure' }, '✓') : null);
/** Zeit auf Lese- und Hörbildschirmen zählt zum Tagesziel */
function track(s, cap = 1200) { const t0 = Date.now(); s.dispose = () => { stop(); const sec = Math.min(cap, (Date.now() - t0) / 1000); if (sec > 15) store.addActivity({ seconds: sec }); }; }

// ---------------------------------------------------------------- Lesen
export function readScreen(s) {
  s.tab ||= 'press';
  const body = h('div', { class: 'stack' });
  const pick = (v) => { s.tab = v; ctx.nav.refresh(); };
  if (s.tab === 'texts') {
    body.append(h('div', { class: 'list' }, ctx.data.texts.map((t) => h('button', { class: 'row-item', onclick: open('text', { text: t.id }) },
      h('span', { class: 'grow' }, h('span', { class: 'medium block', lang: 'es' }, t.title), h('span', { class: 'small muted' }, [ctx.data.themeName.get(t.theme), t.level, t.words ? T(`${t.words} Wörter`, `${t.words} palabras`) : null].filter(Boolean).join(' · '))), done('t:' + t.id)))));
  } else {
    body.append(empty('…'));
    const draw = (d) => {
      const topics = Object.keys(NEWS_TOPICS).filter((k) => d.news.some((n) => n.topic === k));
      const list = d.news.filter((n) => !s.topic || n.topic === s.topic);
      body.replaceChildren(
        h('div', { class: 'chips' }, [['', T('Alles', 'Todo')], ...topics.map((k) => [k, NEWS_TOPICS[k][isEs() ? 1 : 0]])].map(([k, l]) => h('button', { class: 'chip' + ((s.topic || '') === k ? ' on' : ''), onclick: () => { s.topic = k; draw(d); } }, l))),
        h('div', { class: 'small muted' }, T('Stand: ', 'Actualizado: ') + ago(d.updated) + (d.offline ? T(' (ohne Netz)', ' (sin conexión)') : '')),
        h('div', { class: 'list' }, list.slice(0, 60).map((n) => h('button', { class: 'row-item', onclick: open('article', { a: n }) }, h('span', { class: 'grow' }, h('span', { class: 'medium block', lang: 'es' }, n.title), h('span', { class: 'small muted' }, [n.src, n.land, ago(n.t)].filter(Boolean).join(' · '))), done('n:' + n.id)))));
    };
    loadDaily().then(draw).catch(() => body.replaceChildren(empty(T('Nachrichten sind gerade nicht erreichbar. Die eigenen Texte gehen auch ohne Netz.', 'Las noticias no están disponibles. Los textos propios funcionan sin conexión.'))));
  }
  return scaffold({ title: T('Lesen', 'Lectura') }, h('div', { class: 'stack' }, tabs([['press', T('Presse', 'Prensa')], ['texts', T('Texte mit Ton', 'Textos con audio')]], s.tab, pick), body));
}
export function articleScreen(s) {
  track(s, 400);
  loadDict().catch(() => {});
  return scaffold({ title: s.a.src, bottom: h('div', { class: 'row-gap' }, linkBtn(T('Original', 'Original'), s.a.url), btn(T('Mit Aufgaben lesen', 'Leer con ejercicios'), () => { s.dispose?.(); s.dispose = null; ctx.nav.replace({ id: 'runner', title: T('Presse', 'Prensa'), kind: 'news', steps: [{ t: 'news', a: s.a }] }); }, { cls: 'grow' })) },
    articleView(s.a), h('p', { class: 'small muted', style: { marginTop: '14px' } }, T('Das ist der Vorspann, den das Medium selbst veröffentlicht. Tippe auf ein Wort, um es nachzuschlagen.', 'Esta es la entradilla que publica el propio medio. Toca una palabra para consultarla.')));
}
/** Fragen nacheinander; onDone(richtig, gesamt) */
function quiz(questions, onDone) {
  const box = h('div', { class: 'stack' });
  let i = 0, ok = 0;
  const show = () => {
    const q = questions[i];
    const card = h('div', { class: 'card col' }, h('div', { class: 'tiny muted' }, `${i + 1}/${questions.length}`), h('div', { class: 'medium', lang: 'es' }, q.q),
      choices(shuffle(q.o), q.o[0], (r) => {
        if (r) ok++;
        i++;
        const b = btn(i < questions.length ? T('Nächste Frage', 'Siguiente pregunta') : T('Fertig', 'Listo'), () => (i < questions.length ? show() : finish()));
        card.append(b); b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' });
      }));
    box.replaceChildren(card);
  };
  const finish = () => { box.replaceChildren(h('div', { class: 'feedback ' + (ok >= questions.length / 2 ? 'good' : 'neutral') }, h('b', null, T(`${ok} von ${questions.length} richtig`, `${ok} de ${questions.length} correctas`)))); onDone(ok, questions.length); };
  show();
  return box;
}
const glossary = (v, sentence = '') => h('div', { class: 'card col' }, h('div', { class: 'card-title' }, T('Wörter', 'Vocabulario')), h('div', { class: 'list' }, v.map(([es, de]) => {
  const key = es.replace(/^(el|la|los|las) /, '');
  const b = h('button', { class: 'link small' });
  const draw = () => { b.textContent = store.hasOwn(key) ? T('✓ gemerkt', '✓ guardada') : T('Merken', 'Guardar'); };
  b.onclick = () => { if (store.hasOwn(key)) store.removeOwn(key); else store.addOwn(key, { es, de, ex: sentence }); draw(); };
  draw();
  return h('div', { class: 'row-item' }, speakBtn(es), h('span', { class: 'grow' }, h('b', { class: 'block', lang: 'es' }, es), h('span', { class: 'small muted' }, de)), b);
})));

export function textScreen(s) {
  track(s);
  loadDict().catch(() => {});
  const t = ctx.data.texts.find((x) => x.id === s.text);
  const marks = t.v.map(([es]) => es.replace(/^(el|la|los|las) /, '')).filter((x) => !x.includes(' '));
  const ps = t.p.map((p) => tapText(p, { tag: 'p', cls: 'reading', mark: marks }));
  let at = -1;
  const play = btn('', () => { if (at >= 0) { stop(); set(-1); } else playText(t.id, t.p, set); }, { kind: 'outline' });
  const set = (i) => { at = i; ps.forEach((p, k) => p.classList.toggle('now', k === i)); play.textContent = i >= 0 ? T('⏸ Anhalten', '⏸ Parar') : T('▶ Vorlesen', '▶ Escuchar'); };
  set(-1);
  const hide = btn(T('Nur hören', 'Solo escuchar'), () => { const x = body.classList.toggle('blurred'); hide.textContent = x ? T('Text zeigen', 'Mostrar el texto') : T('Nur hören', 'Solo escuchar'); }, { kind: 'text' });
  const body = h('div', { class: 'stack' }, ps);
  return scaffold({ title: ctx.data.themeName.get(t.theme) || T('Text', 'Texto') }, h('div', { class: 'stack' }, h('h2', { lang: 'es' }, t.title), h('div', { class: 'row-gap' }, play, hide), body, glossary(t.v),
    h('div', { class: 'card-title' }, T('Fragen zum Text', 'Preguntas')), quiz(t.q, () => store.markRead('t:' + t.id)),
    h('div', { class: 'tiny muted' }, T('Von einer KI für diese App geschrieben.', 'Escrito por una IA para esta aplicación.'))));
}

// ---------------------------------------------------------------- Videos und Podcasts
const thumb = (id) => h('img', { class: 'thumb', src: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, alt: '', loading: 'lazy', onerror: (e) => { e.target.style.visibility = 'hidden'; } });
const videoRow = (v, curated) => h('button', { class: 'row-item', onclick: open('video', { v, curated }) }, thumb(v.id), h('span', { class: 'grow' }, h('span', { class: 'medium block', lang: 'es' }, v.title), h('span', { class: 'small muted' }, [v.ch, v.level, v.min ? `${v.min} min` : v.t ? ago(v.t) : null].filter(Boolean).join(' · '))), done('y:' + v.id));
export function mediaScreen(s) {
  s.tab ||= 'picked';
  const body = h('div', { class: 'stack' }), pick = (v) => { s.tab = v; ctx.nav.refresh(); };
  const fail = () => body.replaceChildren(empty(T('Gerade nicht erreichbar.', 'No disponible en este momento.')));
  if (s.tab === 'picked') body.append(h('div', { class: 'list' }, ctx.data.videos.map((v) => videoRow(v, true))));
  else {
    body.append(empty('…'));
    loadDaily().then((d) => body.replaceChildren(s.tab === 'fresh' ? h('div', { class: 'list' }, d.videos.map((v) => videoRow(v, false)))
      : d.podcasts.length ? d.podcasts.map((p) => h('div', { class: 'card col' }, h('div', { class: 'row-gap center' }, h('span', { class: 'card-title grow' }, p.name), h('span', { class: 'small muted' }, p.level)), h('div', { class: 'small muted' }, p.sub),
        h('div', { class: 'list' }, p.eps.map((e) => h('button', { class: 'row-item', onclick: open('podcast', { p, e }) }, h('span', { class: 'grow' }, h('span', { class: 'medium block', lang: 'es' }, e.title), h('span', { class: 'small muted' }, [e.dur, ago(e.t)].filter(Boolean).join(' · '))), done('p:' + e.audio)))))) : empty('–'))).catch(fail);
  }
  return scaffold({ title: T('Sehen und hören', 'Vídeo y audio') }, h('div', { class: 'stack' }, tabs([['picked', T('Mit Aufgaben', 'Con ejercicios')], ['fresh', T('Neue Videos', 'Vídeos nuevos')], ['pod', 'Podcasts']], s.tab, pick), body));
}
const TASKS = () => [
  T('Vor dem Hören: Lies den Titel und überlege, welche drei Wörter bestimmt vorkommen.', 'Antes: lee el título y piensa tres palabras que seguro aparecerán.'),
  T('Beim ersten Mal ohne Untertitel: Worum geht es, wer spricht, wo?', 'Primera vez, sin subtítulos: ¿de qué trata, quién habla, dónde?'),
  T('Beim zweiten Mal mit spanischen Untertiteln: Notiere zwei Verben in der Vergangenheit und warum dort Indefinido oder Imperfecto steht.', 'Segunda vez, con subtítulos en español: apunta dos verbos en pasado y por qué van en indefinido o imperfecto.'),
];
const taskCard = () => h('div', { class: 'card col' }, h('div', { class: 'card-title' }, T('So holst du mehr heraus', 'Para aprovecharlo')), h('ol', { class: 'plan-list' }, TASKS().map((x) => h('li', null, x))));
export function videoScreen(s) {
  track(s, 2400);
  const v = s.v, url = 'https://www.youtube.com/watch?v=' + v.id;
  const player = h('div', { class: 'player' });
  const start = () => { const f = h('iframe', { src: `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&cc_lang_pref=es&hl=es&rel=0`, title: v.title }); f.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen'); f.setAttribute('allowfullscreen', ''); f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin'); player.replaceChildren(f); };
  // Erst beim Antippen laden: vorher gehen keine Daten an den Player von YouTube
  player.append(h('button', { class: 'player-start', 'aria-label': T('Video abspielen', 'Reproducir'), onclick: start }, thumb(v.id), h('span', { class: 'play-badge' }, '▶')));
  return scaffold({ title: v.ch }, h('div', { class: 'stack' }, player, h('h2', { class: 'news-title', lang: 'es' }, v.title),
    v.intro ? h('p', null, v.intro) : null, linkBtn(T('Bei YouTube öffnen', 'Abrir en YouTube'), url, 'text'),
    v.v?.length ? glossary(v.v) : null,
    v.q?.length ? [h('div', { class: 'card-title' }, T('Fragen zum Video', 'Preguntas')), quiz(v.q, () => store.markRead('y:' + v.id))] : [taskCard(), btn(T('Gesehen', 'Visto'), () => { store.markRead('y:' + v.id); ctx.nav.back(); }, { kind: 'outline' })]));
}
export function podcastScreen(s) {
  track(s, 2400);
  loadDict().catch(() => {});
  const a = h('audio', { controls: true, preload: 'none', src: s.e.audio, class: 'audio' });
  a.playbackRate = settings.get('rate'); a.onplay = () => { a.playbackRate = settings.get('rate'); };
  const old = s.dispose; s.dispose = () => { a.pause(); old(); };
  const jump = (sec) => btn(`${sec > 0 ? '+' : '−'}${Math.abs(sec)} s`, () => { a.currentTime = Math.max(0, a.currentTime + sec); }, { kind: 'outline' });
  return scaffold({ title: s.p.name }, h('div', { class: 'stack' }, h('h2', { class: 'news-title', lang: 'es' }, s.e.title), a, h('div', { class: 'row-gap' }, jump(-10), jump(30)), s.e.text ? tapText(s.e.text, { tag: 'p', cls: 'reading' }) : null, taskCard(),
    btn(T('Gehört', 'Escuchado'), () => { store.markRead('p:' + s.e.audio); ctx.nav.back(); }, { kind: 'outline' })));
}

// ---------------------------------------------------------------- Schach
const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const NAMES = { k: 'rey', q: 'dama', r: 'torre', b: 'alfil', n: 'caballo', p: 'peón' };
const THEMES = { mateIn1: 'mate en una', mateIn2: 'mate en dos', mateIn3: 'mate en tres', fork: 'ataque doble', pin: 'clavada', skewer: 'enfilada', discoveredAttack: 'ataque a la descubierta', sacrifice: 'sacrificio', endgame: 'final', middlegame: 'medio juego', opening: 'apertura', crushing: 'ventaja decisiva', advantage: 'ventaja', hangingPiece: 'pieza colgada', deflection: 'desviación', attraction: 'atracción', promotion: 'coronación', backRankMate: 'mate del pasillo', capturingDefender: 'eliminar al defensor', quietMove: 'jugada tranquila', defensiveMove: 'jugada defensiva', trappedPiece: 'pieza atrapada', kingsideAttack: 'ataque al enroque', exposedKing: 'rey expuesto', zugzwang: 'zugzwang', mate: 'mate', master: 'partida de maestros', passedPawn: 'peón pasado', advancedPawn: 'peón avanzado', rookEndgame: 'final de torres', pawnEndgame: 'final de peones', intermezzo: 'jugada intermedia', clearance: 'despeje', interference: 'interceptación', xRayAttack: 'rayos X', doubleCheck: 'jaque doble' };
const squares = (fen) => { const m = {}; fen.split(' ')[0].split('/').forEach((row, r) => { let f = 0; for (const c of row) if (/\d/.test(c)) f += Number(c); else m['abcdefgh'[f++] + (8 - r)] = c; }); return m; };
function board(fen, { flip = false, last = '', sel = '', onTap } = {}) {
  const m = squares(fen), files = [...'abcdefgh'], ranks = [8, 7, 6, 5, 4, 3, 2, 1];
  if (flip) { files.reverse(); ranks.reverse(); }
  return h('div', { class: 'board' }, ranks.flatMap((r, ri) => files.map((f, fi) => {
    const q = f + r, p = m[q], dark = ('abcdefgh'.indexOf(f) + r) % 2 === 1;
    const label = q + (p ? `, ${NAMES[p.toLowerCase()]} ${/[A-Z]/.test(p) ? 'blanco' : 'negro'}` : '');
    return h(onTap ? 'button' : 'div', { class: 'sq' + (dark ? ' dk' : '') + (last && (last.slice(0, 2) === q || last.slice(2, 4) === q) ? ' last' : '') + (sel === q ? ' sel' : ''), 'aria-label': onTap ? label : undefined, onclick: onTap ? () => onTap(q, p) : undefined },
      p ? h('span', { class: 'pc ' + (/[A-Z]/.test(p) ? 'wh' : 'bl') }, GLYPH[p.toLowerCase()] + '︎') : null,
      fi === 0 ? h('i', { class: 'co r' }, String(r)) : null, ri === 7 ? h('i', { class: 'co f' }, f) : null);
  })));
}
export function chessScreen(s) {
  const box = h('div', { class: 'stack' });
  loadDaily().then((d) => d.puzzle && box.replaceChildren(h('div', { class: 'card-title' }, T('Aufgabe des Tages', 'Problema del día')), puzzle(d.puzzle))).catch(() => {});
  return scaffold({ title: T('Schach', 'Ajedrez') }, h('div', { class: 'stack' }, box,
    h('div', { class: 'card-title' }, T('Partien auf Spanisch nachspielen', 'Partidas comentadas')),
    h('div', { class: 'list' }, ctx.data.chess.games.map((g) => h('button', { class: 'row-item', onclick: open('game', { game: g.id }) }, h('span', { class: 'grow' }, h('span', { class: 'medium block', lang: 'es' }, g.title), h('span', { class: 'small muted', lang: 'es' }, g.sub)), done('c:' + g.id)))),
    h('div', { class: 'card-title' }, T('Texte über Schach', 'Textos sobre ajedrez')),
    h('div', { class: 'list' }, ctx.data.texts.filter((t) => t.theme === 'ajedrez').map((t) => h('button', { class: 'row-item', onclick: open('text', { text: t.id }) }, h('span', { class: 'grow medium', lang: 'es' }, t.title), done('t:' + t.id)))),
    h('div', { class: 'card col' }, h('div', { class: 'card-title' }, T('Schachwörter', 'Vocabulario de ajedrez')), h('div', { class: 'list' }, ctx.data.chess.vocab.map(([es, sym, de]) => h('div', { class: 'row-item' }, speakBtn(es), h('b', { class: 'grow', lang: 'es' }, es), sym ? h('span', { class: 'chip' }, sym) : null, h('span', { class: 'muted' }, de))))),
    btn(T('Schachvokabeln üben', 'Practicar este vocabulario'), open('words', { theme: 'ajedrez' }), { kind: 'outline' })));
}
function puzzle(p) {
  const key = 'z:' + p.id, box = h('div', { class: 'card col' }), flip = p.side === 'b';
  let i = 0, fen = p.f, last = '', sel = '', hints = 0;
  const themes = p.themes.map((t) => THEMES[t]).filter(Boolean);
  const msg = h('div', { class: 'small', lang: 'es', role: 'status' }), who = flip ? 'negras' : 'blancas';
  msg.textContent = `Juegan las ${who}. Toca la pieza y después la casilla.`;
  const over = () => i >= p.steps.length;
  const draw = () => box.replaceChildren(h('div', { class: 'row-gap center' }, h('b', { class: 'grow', lang: 'es' }, `Juegan las ${who}`), h('span', { class: 'small muted' }, `Lichess ${p.rating}`)),
    board(fen, { flip, last, sel, onTap: over() ? null : tap }), msg,
    over() ? h('div', { class: 'feedback good', lang: 'es' }, h('b', null, '¡Resuelto!'), h('div', { class: 'small' }, p.steps.map((x) => x.s).join(' '), themes.length ? ` (${themes.join(', ')})` : ''))
      : h('div', { class: 'row-gap' }, btn(T('Tipp', 'Pista'), hint, { kind: 'outline' }), linkBtn('Lichess', 'https://lichess.org/training/' + p.id, 'text')));
  const step = () => { const x = p.steps[i++]; fen = x.f; last = x.m; return x; };
  const tap = (q, pc) => {
    const mine = pc && /[A-Z]/.test(pc) === !flip;
    if (mine) { sel = q; return draw(); }
    if (!sel) return;
    const want = p.steps[i].m, move = sel + q;
    sel = '';
    if (want.slice(0, 4) !== move) { msg.textContent = 'Esa jugada no es la mejor. Inténtalo otra vez.'; return draw(); }
    const x = step();
    if (over()) { store.markRead(key); return draw(); }
    msg.textContent = `Bien: ${x.s}.`;
    draw();
    setTimeout(() => { const y = step(); msg.textContent = `Bien: ${x.s}. Las ${flip ? 'blancas' : 'negras'} responden ${y.s}. ¿Y ahora?`; if (over()) store.markRead(key); draw(); }, 700);
  };
  const hint = () => {
    const x = p.steps[i], pc = squares(fen)[x.m.slice(0, 2)];
    msg.textContent = hints++ === 0 && themes.length ? `Tema: ${themes.join(', ')}.` : hints < 3 ? `Mueve ${{ q: 'la dama', r: 'la torre' }[pc.toLowerCase()] || 'el ' + NAMES[pc.toLowerCase()]} de ${x.m.slice(0, 2)}.` : `La jugada es ${x.s}.`;
  };
  draw();
  return box;
}
export function gameScreen(s) {
  track(s, 900);
  loadDict().catch(() => {});
  const g = ctx.data.chess.games.find((x) => x.id === s.game);
  let i = 0;
  const host = h('div', { class: 'stack' });
  const go = (n) => { i = Math.max(0, Math.min(g.ply.length - 1, n)); if (i === g.ply.length - 1) store.markRead('c:' + g.id); draw(); };
  // Zum nächsten kommentierten Zug springen
  const jump = () => { let k = i + 1; while (k < g.ply.length - 1 && !g.ply[k].c) k++; go(k); };
  const draw = () => {
    const x = g.ply[i];
    let k = i; while (k > 0 && !g.ply[k].c) k--;
    const c = g.ply[k].c;
    host.replaceChildren(board(x.f, { last: x.m || '' }), h('div', { class: 'row-gap center' }, h('b', { class: 'grow big-ex', lang: 'es' }, x.s || 'Posición inicial'), h('span', { class: 'small muted' }, `${i}/${g.ply.length - 1}`)),
      c ? h('div', { class: 'card col' + (k === i ? '' : ' dim') }, k !== i ? h('div', { class: 'tiny muted' }, g.ply[k].s) : null, h('div', { class: 'row-gap center' }, tapText(c, { tag: 'div', cls: 'grow reading' }), speakBtn(c))) : null);
  };
  draw();
  return scaffold({ title: T('Schach', 'Ajedrez'), bottom: h('div', { class: 'row-gap' }, btn('⏮', () => go(0), { kind: 'outline' }), btn('◀', () => go(i - 1), { kind: 'outline', cls: 'grow' }), btn('▶', () => go(i + 1), { cls: 'grow' }), btn(T('Kommentar', 'Comentario'), jump, { kind: 'outline' })) },
    h('div', { class: 'stack' }, h('h2', { class: 'news-title', lang: 'es' }, g.title), h('div', { class: 'small muted', lang: 'es' }, g.sub), host));
}

// ---------------------------------------------------------------- Brücken
const SECTION_HINT = { falsos: ['Wörter, die nach Französisch, Englisch oder Deutsch aussehen und etwas anderes heißen.', 'Palabras que parecen francesas, inglesas o alemanas y significan otra cosa.'], patrones: ['Regelmäßige Lautentsprechungen zum Französischen.', 'Correspondencias regulares con el francés.'], aspecto: ['Vollendet und unvollendet hilft bei Indefinido und Imperfecto.', 'El aspecto ruso ayuda con indefinido e imperfecto.'], frances: ['Sätze, in denen das Spanische anders gebaut ist als das Französische.', 'Frases en que el español se construye de otra manera que el francés.'] };
export function bridgesScreen(s) {
  s.tab ||= ctx.data.bridges[0].id;
  const b = ctx.data.bridges.find((x) => x.id === s.tab), short = { falsos: T('Falsche Freunde', 'Falsos amigos'), patrones: T('Lautbrücken', 'Sonidos'), aspecto: T('Russisch', 'Ruso'), frances: T('Französisch', 'Francés') };
  const tip = ctx.data.topics.flatMap((t) => t.bridges.filter(([l]) => l === { aspecto: 'ru', frances: 'fr' }[b.id]).map(([, x]) => [t, x]));
  return scaffold({ title: T('Brücken', 'Puentes'), bottom: b.id === 'falsos' ? btn(T('Falsche Freunde testen', 'Poner a prueba los falsos amigos'), falseFriends, { cls: 'wide' }) : null }, h('div', { class: 'stack' },
    tabs(ctx.data.bridges.map((x) => [x.id, short[x.id] || x.title]), s.tab, (v) => { s.tab = v; ctx.nav.refresh(); }),
    h('p', { class: 'muted' }, SECTION_HINT[b.id]?.[isEs() ? 1 : 0]),
    h('div', { class: 'list' }, b.rows.map(([x, y, z]) => {
      const esFirst = b.id === 'falsos', es = esFirst ? x : y;
      return h('div', { class: 'row-item top' }, b.id !== 'patrones' ? speakBtn(es) : null, h('div', { class: 'grow' }, h('div', { class: 'medium', lang: esFirst ? 'es' : undefined }, x), h('div', { class: esFirst ? '' : 'primary-text medium', lang: esFirst ? undefined : 'es' }, y), h('div', { class: 'small muted' }, z)));
    })),
    tip.length ? [h('div', { class: 'card-title' }, T('Aus den Grammatikthemen', 'De los temas de gramática')), tip.map(([t, x]) => h('button', { class: 'card col clickable', onclick: open('topic', { topic: t.id }) }, h('b', null, t.title), h('span', { class: 'small' }, x.replace(/\*/g, ''))))] : null));
}
function falseFriends() {
  const rows = ctx.data.bridges.find((x) => x.id === 'falsos').rows;
  // Die naheliegende falsche Bedeutung steht im Hinweis in Klammern
  const qs = shuffle(rows).slice(0, 10).map(([es, de, note]) => {
    const trap = [...note.matchAll(/\(([^)]+)\)/g)].map((m) => m[1]);
    return { q: es, note, o: uniq([de, ...trap, ...shuffle(rows.filter((r) => r[1] !== de)).map((r) => r[1])]).slice(0, 3) };
  });
  ctx.nav.push({ id: 'friends', qs });
}
export function friendsScreen(s) {
  let i = 0, ok = 0;
  const host = h('div', { class: 'stack' });
  const show = () => {
    const q = s.qs[i], foot = h('div', { class: 'stack' });
    host.replaceChildren(h('div', { class: 'tiny muted' }, `${i + 1}/${s.qs.length}`), h('div', { class: 'prompt-card' }, h('div', { class: 'prompt-es', lang: 'es' }, q.q), speakBtn(q.q)),
      choices(shuffle(q.o), q.o[0], (r) => {
        if (r) ok++;
        i++;
        const b = btn(T('Weiter', 'Seguir'), () => (i < s.qs.length ? show() : host.replaceChildren(h('div', { class: 'feedback good' }, h('b', null, T(`${ok} von ${i} richtig`, `${ok} de ${i} correctas`))), btn(T('Fertig', 'Listo'), () => ctx.nav.back()))), { cls: 'wide' });
        foot.append(h('div', { class: 'feedback ' + (r ? 'good' : 'bad') }, h('b', null, `${q.q} = ${q.o[0]}`), h('div', { class: 'small' }, q.note)), b);
        b.focus({ preventScroll: true });
      }, undefined, 'de'), foot);
  };
  track(s, 300);
  show();
  return scaffold({ title: T('Falsche Freunde', 'Falsos amigos') }, host);
}

// Einstieg: Inhalte laden, Navigation, Design.
import { ctx, T, isEs } from './ctx.js';
import { settings } from './settings.js';
import { h } from './util.js';
import { loadContent, loadDaily } from './core/content.js';
import { initAudio } from './audio.js';
import { initSync } from './sync.js';
import { initReminders } from './reminders.js';
import { bridge, isApp } from './platform.js';
import { settingsScreen } from './ui/settings.js';
import { runner, summary } from './ui/runner.js';
import * as s from './ui/screens.js';
import * as m from './ui/media.js';

const registry = {
  home: s.home, grammar: s.grammarScreen, topic: s.topicScreen, verbs: s.verbsScreen, conj: s.conjScreen, vocab: s.vocabScreen, words: s.wordsScreen, lookup: s.lookupScreen, progress: s.progressScreen,
  read: m.readScreen, article: m.articleScreen, text: m.textScreen, media: m.mediaScreen, video: m.videoScreen, podcast: m.podcastScreen, chess: m.chessScreen, game: m.gameScreen, bridges: m.bridgesScreen, friends: m.friendsScreen,
  settings: settingsScreen, runner, summary,
};
/** Bildschirme mit laufendem Inhalt: bei entfernten Änderungen nicht neu aufbauen */
const LIVE = ['runner', 'text', 'video', 'podcast', 'game', 'chess', 'friends', 'article', 'lookup', 'settings'];

const stack = [{ id: 'home' }];
let skipPop = 0;
const root = () => document.getElementById('app');
const top = () => stack[stack.length - 1];
function render(keepScroll) {
  const t = top(), y = keepScroll ? t.y || 0 : 0;
  root().replaceChildren(registry[t.id](t));
  window.scrollTo(0, y);
}
const leave = () => { top().y = window.scrollY; top().dispose?.(); };

ctx.nav = {
  top, canBack: () => stack.length > 1,
  push(x) { leave(); stack.push(x); history.pushState({ n: stack.length }, ''); render(); },
  replace(x) { leave(); stack[stack.length - 1] = x; render(); },
  refresh() { render(); },
  back() { if (stack.length <= 1) return; leave(); stack.pop(); skipPop++; history.back(); render(true); },
  goHome() { const n = stack.length - 1; if (!n) return render(); leave(); stack.length = 1; skipPop++; history.go(-n); render(); },
};
ctx.showTopic = s.showTopic;

window.addEventListener('popstate', () => {
  if (skipPop > 0) { skipPop--; return; }
  const dialog = document.querySelector('.modal-back');
  if (dialog) { dialog.remove(); history.pushState({ n: stack.length }, ''); return; }
  if (stack.length <= 1) return;
  if (top().guard) { history.pushState({ n: stack.length }, ''); top().guard(); return; }
  leave(); stack.pop(); render(true);
});
/** Zurück-Taste der Android-App: true, wenn die App selbst etwas getan hat */
window.appBack = () => {
  const dialog = document.querySelector('.modal-back');
  if (dialog) { dialog.remove(); return true; }
  if (top().guard) { top().guard(); return true; }
  if (stack.length <= 1) return false;
  ctx.nav.back();
  return true;
};
function applyTheme() {
  const dark = settings.get('dark');
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.lang = isEs() ? 'es' : 'de';
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = dark ? '#12130f' : '#fffcf5';
  bridge?.setDark?.(dark);
}

async function main() {
  applyTheme();
  settings.on(applyTheme);
  try { [ctx.data] = await Promise.all([loadContent(), initAudio()]); } catch (e) {
    root().replaceChildren(h('div', { class: 'loading err' }, h('p', null, T('Die Inhalte konnten nicht geladen werden. Prüfe die Verbindung und lade neu.', 'No se pudo cargar el contenido. Revisa la conexión y recarga.')), h('p', { class: 'small muted' }, e.message)));
    return;
  }
  history.replaceState({ n: 1 }, '');
  loadDaily().catch(() => {});
  render();
  initReminders();
  let queued = false;
  initSync(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; if (!LIVE.includes(top().id) && !document.querySelector('.modal-back')) { top().y = window.scrollY; render(true); } });
  });
  if (!isApp && 'serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
  // Über Mitternacht oder nach langer Pause offen: Startseite und Nachrichten auffrischen
  let day = new Date().toDateString(), hidden = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hidden = Date.now(); return; }
    if (Date.now() - hidden > 3600000) loadDaily(true).catch(() => {}).finally(() => { if (top().id === 'home') render(); });
    else if (new Date().toDateString() !== day && top().id === 'home') render();
    day = new Date().toDateString();
  });
}
main();

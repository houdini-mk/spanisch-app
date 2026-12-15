// Inhalte laden und bereitstellen.
import { isApp } from '../platform.js';

const json = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); };
/** Die Android-App holt die Tagesdatei von der Website, weil sie sonst veralten würde */
const DAILY = isApp ? 'https://houdini-mk.github.io/spanisch-app/data/daily.json' : 'data/daily.json';
const CACHE = 'es.daily.v1';

export const GROUPS = ['Vergangenheit', 'Subjuntivo', 'Verben', 'Pronomen', 'Präpositionen', 'Satzbau', 'Substantive', 'Wortwahl', 'Rechtschreibung'];
export const GROUPS_ES = { Vergangenheit: 'Pasado', Subjuntivo: 'Subjuntivo', Verben: 'Verbos', Pronomen: 'Pronombres', Präpositionen: 'Preposiciones', Satzbau: 'Sintaxis', Substantive: 'Sustantivos', Wortwahl: 'Léxico', Rechtschreibung: 'Ortografía' };
export const NEWS_TOPICS = { actualidad: ['Aktuelles', 'Actualidad'], economia: ['Wirtschaft', 'Economía'], america: ['Lateinamerika', 'América Latina'], cultura: ['Kultur', 'Cultura'], deporte: ['Sport', 'Deporte'], ajedrez: ['Schach', 'Ajedrez'], fondo: ['Hintergrund', 'A fondo'] };

export async function loadContent() {
  const [g, v, bridges, texts, chess, videos] = await Promise.all(['grammar', 'vocab', 'bridges', 'texts', 'chess', 'videos'].map((n) => json(`data/${n}.json`)));
  const topics = Array.isArray(g) ? g : g.topics;
  const d = { topics, words: v.words.map((w) => ({ ...w, key: 'v:' + w.id })), themes: v.themes, bridges, texts, chess, videos: Array.isArray(videos) ? videos : videos.videos };
  d.topic = new Map(topics.map((t) => [t.id, t]));
  d.item = new Map(topics.flatMap((t) => t.items.map((i) => [i.id, { ...i, topic: t.id }])));
  d.word = new Map(d.words.map((w) => [w.id, w]));
  d.themeName = new Map(v.themes);
  return d;
}

let daily = null, loading = null;
export function loadDaily(force = false) {
  if (daily && !force) return Promise.resolve(daily);
  return loading || (loading = json(DAILY + (force || isApp ? '?t=' + Math.floor(Date.now() / 600000) : '')).then((d) => {
    daily = d;
    try { localStorage.setItem(CACHE, JSON.stringify(d)); } catch { /* zu groß: nur im Speicher */ }
    return d;
  }).catch((e) => {
    // Ohne Netz: letzter gespeicherter Stand
    const s = localStorage.getItem(CACHE);
    if (!s) throw e;
    daily = JSON.parse(s); daily.offline = true;
    return daily;
  }).finally(() => { loading = null; }));
}
export const dailyNow = () => daily;

// Einstellungen, nur auf diesem Gerät. Eigener Präfix „es.“, weil sich die Seite die Adresse mit der Chinesisch-App teilt.
const KEY = 'es.settings.v1';
const DEFAULTS = {
  lang: 'de', dark: true, minutes: 15, typing: true, autoplay: true, rate: 1, bridges: ['fr', 'en', 'ru'],
  themesOff: [], latam: true, vosotros: true, reminder: false, reminderTime: '19:00',
};
class Settings {
  constructor() {
    this.v = { ...DEFAULTS };
    try { this.v = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* Standard */ }
    this.listeners = new Set();
  }
  get(k) { return this.v[k]; }
  set(k, x) {
    this.v[k] = x;
    try { localStorage.setItem(KEY, JSON.stringify(this.v)); } catch { /* gesperrt */ }
    this.listeners.forEach((f) => f(k));
  }
  on(f) { this.listeners.add(f); }
}
export const settings = new Settings();

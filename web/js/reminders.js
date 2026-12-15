// Erinnerungen der Android-App. Die App plant die Meldung selbst; hier nur Einstellung und Stand.
import { settings } from './settings.js';
import { ctx } from './ctx.js';
import { store, dayKey } from './core/state.js';
import { bridge, isApp, ask } from './platform.js';
import { dueWords, ranked } from './core/plan.js';

export function pushReminder() {
  if (!bridge?.setReminder || !ctx.data) return;
  const days = Object.keys(store.state.days).sort(), today = store.today();
  bridge.setReminder(JSON.stringify({
    enabled: settings.get('reminder'), time: settings.get('reminderTime'),
    learnedToday: today.seconds >= 240 ? dayKey() : '', lastLearned: days[days.length - 1] || '',
    due: dueWords(ctx.data).length, topic: ranked(ctx.data.topics)[0].title, minutes: settings.get('minutes'),
  }));
}
export async function enableReminder(on) {
  if (on) { const ok = await ask('requestNotifications').catch(() => false); if (!ok || ok === 'false') return false; }
  settings.set('reminder', on);
  return true;
}
export function initReminders() {
  if (!isApp) return;
  let timer = null;
  const later = () => { clearTimeout(timer); timer = setTimeout(pushReminder, 1500); };
  store.onChange(later); settings.on(later); later();
}

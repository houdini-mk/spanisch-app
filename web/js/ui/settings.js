// Einstellungen, Anmeldung, Sicherung, Quellen.
import { h } from '../util.js';
import { ctx, T } from '../ctx.js';
import { settings } from '../settings.js';
import { store } from '../core/state.js';
import { sync } from '../sync.js';
import { bridge, isApp } from '../platform.js';
import { enableReminder } from '../reminders.js';
import { modal, btn, scaffold, toast, infoDialog, say } from './common.js';

const SOURCES = () => T(`Grammatik, Wortschatz, Lesetexte, Brücken und Schachkommentare wurden für diese App von einer KI geschrieben. Muttersprachler haben sie nicht geprüft, Fehler sind möglich.

Presse: Überschrift und Vorspann aus den öffentlichen RSS-Angeboten der genannten Medien, mit Link zum Original. Die Rechte liegen bei den Medien. Längere Auszüge stammen nur aus Quellen mit freier Lizenz: Global Voices (CC BY 3.0) und The Conversation (CC BY-ND 4.0).

Wörterbuch: WikDict und Wiktionary (CC BY-SA), Häufigkeiten aus FrequencyWords (CC BY-SA 4.0).

Schachaufgaben: Lichess (CC0). Partien: gemeinfrei.

Wiederholungsplan: FSRS-6 (open-spaced-repetition, MIT).

Stimmen: künstliche Stimmen von Microsoft. Videos und Podcasts laufen bei YouTube und den jeweiligen Anbietern.`,
`La gramática, el vocabulario, los textos, los puentes y los comentarios de ajedrez los escribió una IA para esta aplicación. No los ha revisado ningún hablante nativo; puede haber errores.

Prensa: titular y entradilla de los canales RSS públicos de cada medio, con enlace al original. Los derechos son de los medios. Solo hay extractos más largos de fuentes con licencia libre: Global Voices (CC BY 3.0) y The Conversation (CC BY-ND 4.0).

Diccionario: WikDict y Wiktionary (CC BY-SA), frecuencias de FrequencyWords (CC BY-SA 4.0).

Problemas de ajedrez: Lichess (CC0). Partidas: dominio público.

Repasos: FSRS-6 (open-spaced-repetition, MIT).

Voces: voces artificiales de Microsoft. Los vídeos y pódcast se reproducen en YouTube y en las plataformas de cada medio.`);

const seg = (label, options, value, onPick, desc) => h('div', { class: 'seg-row' }, h('span', { class: 'sw-title' }, label), desc ? h('span', { class: 'sw-desc' }, desc) : null,
  h('div', { class: 'seg' }, options.map(([v, t]) => h('button', { class: 'seg-btn' + (value === v ? ' on' : ''), 'aria-pressed': String(value === v), onclick: () => onPick(v) }, t))));
const sw = (label, desc, checked, onchange) => h('label', { class: 'switch-row' }, h('span', { class: 'grow' }, h('span', { class: 'sw-title' }, label), desc ? h('span', { class: 'sw-desc' }, desc) : null),
  h('input', { type: 'checkbox', class: 'switch', checked, onchange: (e) => onchange(e.target.checked, e.target) }));
const toggleIn = (key, v) => { const a = settings.get(key); settings.set(key, a.includes(v) ? a.filter((x) => x !== v) : [...a, v]); };

export function settingsScreen() {
  const g = (k) => settings.get(k), re = () => ctx.nav.refresh();
  const set = (k) => (v) => { settings.set(k, v); re(); };
  return scaffold({ title: T('Einstellungen', 'Ajustes') }, h('div', { class: 'settings' },
    seg(T('Tagesziel (Minuten)', 'Objetivo diario (minutos)'), [5, 10, 15, 20, 30].map((v) => [v, String(v)]), g('minutes'), set('minutes'), T('Danach richtet sich die Länge der Einheit.', 'De él depende la duración de la sesión.')),
    seg(T('Sprache der Oberfläche', 'Idioma de la interfaz'), [['de', 'Deutsch'], ['es', 'Español']], g('lang'), set('lang'), T('Die Grammatikerklärungen bleiben deutsch.', 'Las explicaciones gramaticales siguen en alemán.')),
    sw(T('Dunkles Design', 'Tema oscuro'), null, g('dark'), (v) => settings.set('dark', v)),
    sw(T('Vokabeln tippen', 'Escribir el vocabulario'), T('Aus: Karten umdrehen und selbst bewerten.', 'Desactivado: girar tarjetas y valorarse.'), g('typing'), (v) => settings.set('typing', v)),
    sw(T('Wörter und Sätze automatisch vorlesen', 'Leer en voz alta automáticamente'), null, g('autoplay'), (v) => settings.set('autoplay', v)),
    sw(T('vosotros üben', 'Practicar vosotros'), T('In Lateinamerika ungebräuchlich.', 'No se usa en América Latina.'), g('vosotros'), (v) => settings.set('vosotros', v)),
    h('div', { class: 'seg-row' }, h('span', { class: 'sw-title' }, T('Sprechtempo', 'Velocidad')), h('div', { class: 'row-gap center' },
      h('input', { type: 'range', class: 'grow', min: 0.6, max: 1.2, step: 0.05, value: g('rate'), 'aria-label': T('Sprechtempo', 'Velocidad'), onchange: (e) => { settings.set('rate', parseFloat(e.target.value)); say('La nueva ley entra en vigor en enero.'); } }))),
    chips(T('Brücken anzeigen zu', 'Mostrar puentes con'), [['fr', T('Französisch', 'francés')], ['en', T('Englisch', 'inglés')], ['ru', T('Russisch', 'ruso')]], (v) => g('bridges').includes(v), (v) => { toggleIn('bridges', v); re(); }),
    chips(T('Neue Wörter aus diesen Themen', 'Palabras nuevas de estos temas'), ctx.data.themes, (v) => !g('themesOff').includes(v), (v) => { toggleIn('themesOff', v); re(); }),
    isApp ? reminder(re) : calendar(),
    syncBox(),
    h('div', { class: 'sync-box' }, h('span', { class: 'sw-title' }, T('Sicherung', 'Copia de seguridad')), h('div', { class: 'row-gap wrap' },
      btn(T('Lernstand sichern', 'Guardar copia'), exportFile, { kind: 'outline' }), btn(T('Einspielen', 'Restaurar'), importFile, { kind: 'outline' }))),
    btn(T('Quellen und Lizenzen', 'Fuentes y licencias'), () => infoDialog(T('Quellen und Lizenzen', 'Fuentes y licencias'), SOURCES()), { kind: 'text' })));
}
const chips = (label, options, on, pick) => h('div', { class: 'seg-row' }, h('span', { class: 'sw-title' }, label), h('div', { class: 'chips' }, options.map(([v, t]) => h('button', { class: 'chip' + (on(v) ? ' on' : ''), 'aria-pressed': String(on(v)), onclick: () => pick(v) }, t))));

function reminder(re) {
  return h('div', { class: 'seg-row' }, sw(T('Tägliche Erinnerung', 'Recordatorio diario'), T('Höchstens eine am Tag und nur, wenn du noch nicht gelernt hast.', 'Como máximo uno al día y solo si aún no has practicado.'), settings.get('reminder'), async (v, el) => { if (!(await enableReminder(v))) el.checked = false; re(); }),
    settings.get('reminder') ? h('input', { type: 'time', class: 'select', value: settings.get('reminderTime'), onchange: (e) => settings.set('reminderTime', e.target.value) }) : null);
}
function calendar() {
  const time = h('input', { type: 'time', class: 'select', 'aria-label': T('Uhrzeit', 'Hora'), value: settings.get('reminderTime'), onchange: (e) => settings.set('reminderTime', e.target.value) });
  return h('div', { class: 'seg-row' }, h('span', { class: 'sw-title' }, T('Erinnerung', 'Recordatorio')), h('span', { class: 'sw-desc' }, T('Die Android-App erinnert selbst. Am Computer: täglichen Kalendereintrag speichern.', 'La aplicación de Android avisa sola. En el ordenador: guarda una cita diaria.')),
    h('div', { class: 'row-gap' }, time, btn(T('Kalendereintrag', 'Cita de calendario'), () => ics(time.value || '19:00'), { kind: 'outline' })));
}
function download(name, text, type) {
  if (isApp && bridge.saveFile) return bridge.saveFile(name, text);
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.appendChild(a); a.click(); a.remove();
}
function ics(hhmm) {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  download('spanisch-lernen.ics', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Spanisch//DE', 'BEGIN:VEVENT', 'UID:spanisch-daily@local', `DTSTAMP:${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T000000`,
    `DTSTART:${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${hhmm.replace(':', '')}00`, 'DURATION:PT15M', 'RRULE:FREQ=DAILY', 'SUMMARY:Spanisch lernen', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Spanisch lernen', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'), 'text/calendar');
}
const exportFile = () => download(`spanisch-lernstand-${new Date().toISOString().slice(0, 10)}.json`, store.exportText(), 'application/json');
function importFile() {
  const i = h('input', { type: 'file', accept: '.json,application/json', onchange: async () => {
    try { store.importText(await i.files[0].text()); toast(T('Eingespielt und mit dem jetzigen Stand zusammengeführt.', 'Restaurado y combinado con el estado actual.')); }
    catch (e) { infoDialog(T('Das hat nicht geklappt', 'No ha funcionado'), T('Die Datei ist keine Sicherung dieser App.', 'El archivo no es una copia de esta aplicación.')); }
  } });
  i.click();
}
function syncBox() {
  const box = h('div', { class: 'sync-box' });
  const label = { nocfg: T('Hier nicht eingerichtet. Dein Lernstand bleibt auf diesem Gerät.', 'No configurado. El progreso queda en este dispositivo.'), busy: T('Gleicht ab …', 'Sincronizando…'), idle: T('Abgeglichen', 'Sincronizado'), error: T('Abgleich gestört, wird wiederholt', 'Error de sincronización; se reintentará') };
  const draw = () => {
    const s = sync.status;
    box.replaceChildren(h('div', { class: 'sw-title' }, T('Konto', 'Cuenta')),
      s === 'nocfg' ? h('div', { class: 'muted small' }, label.nocfg)
        : sync.user ? [h('div', { class: 'small' }, T('Angemeldet als ', 'Sesión de ') + sync.user.name), h('div', { class: 'small ' + (s === 'error' ? 'bad-text' : 'muted') }, (label[s] || '') + (sync.error ? ` (${sync.error})` : '')), btn(T('Abmelden', 'Cerrar sesión'), () => sync.signOut(), { kind: 'outline' })]
          : [h('div', { class: 'muted small' }, T('Mit Google anmelden, damit Handy und Computer denselben Lernstand haben. Dein Chinesisch-Fortschritt bleibt davon getrennt.', 'Inicia sesión con Google para compartir el progreso entre el móvil y el ordenador.')), btn(T('Mit Google anmelden', 'Iniciar sesión con Google'), () => sync.signIn?.(), { disabled: !sync.signIn }), s === 'error' ? h('div', { class: 'small bad-text' }, sync.error) : null]);
  };
  draw();
  const on = () => { if (box.isConnected) draw(); else window.removeEventListener('es-sync', on); };
  window.addEventListener('es-sync', on);
  return box;
}

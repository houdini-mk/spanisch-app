// Gemeinsamer Kontext: Navigation, Sprache der Oberfläche, Inhalte.
import { settings } from './settings.js';

export const ctx = { nav: null, data: null };
/** Text in der gewählten Oberflächensprache */
export const T = (de, es) => (settings.get('lang') === 'es' ? es : de);
export const isEs = () => settings.get('lang') === 'es';

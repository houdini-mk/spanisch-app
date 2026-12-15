// Ton: zuerst die mitgelieferte Aufnahme, sonst die spanische Stimme des Geräts.
import { settings } from './settings.js';
import { bridge, isApp } from './platform.js';

let index = {}, voice = null, playing = null, token = 0;
const synth = () => 'speechSynthesis' in window;
function pickVoice() {
  if (!synth()) return;
  const vs = speechSynthesis.getVoices().filter((v) => /^es/i.test(v.lang));
  voice = vs.find((v) => /es[-_]ES/i.test(v.lang) && /Natural|Online|Google/i.test(v.name)) || vs.find((v) => /es[-_]ES/i.test(v.lang)) || vs[0] || null;
}
export async function initAudio() {
  if (!isApp && synth()) { pickVoice(); speechSynthesis.addEventListener('voiceschanged', pickVoice); }
  try { const r = await fetch('data/audio.json'); if (r.ok) index = await r.json(); } catch { /* ohne Aufnahmen */ }
}
export const recording = (text) => index[text];
export const canSpeak = (text) => !!index[text] || (isApp ? !!bridge.hasVoice?.() : !!voice);
const url = (key) => `data/audio/${key}.mp3`;

export function stop() {
  token++;
  if (playing) { playing.pause(); playing = null; }
  if (isApp) bridge.stopSpeaking?.(); else if (synth()) speechSynthesis.cancel();
}
function playUrl(src, my, rate = settings.get('rate')) {
  return new Promise((done) => {
    const a = new Audio(src);
    playing = a; a.playbackRate = rate; a.preservesPitch = true;
    a.onended = () => done(true); a.onerror = () => done(false); a.onpause = () => { if (my !== token) done(false); };
    a.play().catch(() => done(false));
  });
}
function tts(text, rate = settings.get('rate')) {
  if (isApp) return bridge.speak?.(JSON.stringify([text]), rate);
  if (!synth()) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'es-ES'; if (voice) u.voice = voice; u.rate = rate;
  speechSynthesis.speak(u);
}
export async function say(text, rate) {
  stop();
  const my = token, key = index[text];
  if (key && (await playUrl(url(key), my, rate))) return;
  if (my === token) tts(text, rate);
}
/** Absätze eines Lesetexts der Reihe nach; onPart(i) zum Mitlesen, onPart(-1) am Ende */
export async function playText(id, paragraphs, onPart, from = 0) {
  stop();
  const my = token, keys = index['t:' + id];
  for (let i = from; i < paragraphs.length; i++) {
    if (my !== token) return;
    onPart(i);
    if (keys?.[i]) await playUrl(url(keys[i]), my); else { tts(paragraphs[i]); return; }
  }
  if (my === token) onPart(-1);
}
export const textVoice = (id) => index['v:' + id];

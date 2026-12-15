// Vergleich getippter Antworten.
const FOLD = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u' };
/** Kleinschreibung, einheitliche Leer- und Satzzeichen; Akzente und ñ bleiben */
export const norm = (s) => s.toLowerCase().normalize('NFC').replace(/[.,;:!?¡¿«»„“”"()…]/g, ' ').replace(/[’`´]/g, "'").replace(/\s+/g, ' ').trim();
export const fold = (s) => norm(s).replace(/[áéíóúü]/g, (c) => FOLD[c]);

/** 'ok' | 'accent' (nur Akzente falsch) | 'typo' (ein Buchstabe, nur bei langen Antworten) | 'no' */
export function check(input, answers, { typo = false } = {}) {
  const i = norm(input);
  if (!i) return 'no';
  if (answers.some((a) => norm(a) === i)) return 'ok';
  if (answers.some((a) => fold(a) === fold(input))) return 'accent';
  if (typo && answers.some((a) => a.length > 6 && distance(fold(a), fold(input)) === 1 && sameShape(norm(a), i))) return 'typo';
  return 'no';
}
/** Tippfehler nur gelten lassen, wenn Wortzahl und alle Wortenden stimmen: Endungen tragen die Grammatik */
const sameShape = (a, b) => { const x = fold(a).split(' '), y = fold(b).split(' '); return x.length === y.length && x.every((w, k) => w.length > 4 ? w.slice(-3) === y[k].slice(-3) : w === y[k]); };
export function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}
/** Wörter der Lösung, die in der Eingabe fehlen (für die Hervorhebung): Längste gemeinsame Folge */
export function diffWords(input, solution) {
  const a = norm(input).split(' '), raw = solution.split(' '), b = raw.map(norm);
  const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const hit = new Set();
  for (let i = 0, j = 0; i < a.length && j < b.length;) { if (a[i] === b[j]) { hit.add(j); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  return raw.map((w, j) => ({ w, ok: hit.has(j) || !b[j] }));
}

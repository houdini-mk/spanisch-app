// Spanische Konjugation. Geprüft mit tools/test_conj.mjs gegen eine Häufigkeitsliste echter Formen.

export const PERSONS = ['yo', 'tú', 'él / ella', 'nosotros', 'vosotros', 'ellos / ustedes'];
export const TENSES = {
  pres: { de: 'Presente', hint: 'ich mache' },
  imperf: { de: 'Imperfecto', hint: 'ich machte (Hintergrund, Gewohnheit)' },
  indef: { de: 'Indefinido', hint: 'ich machte (abgeschlossen)' },
  perf: { de: 'Pretérito perfecto', hint: 'ich habe gemacht (bis heute)' },
  plus: { de: 'Pluscuamperfecto', hint: 'ich hatte gemacht' },
  fut: { de: 'Futuro', hint: 'ich werde machen' },
  cond: { de: 'Condicional', hint: 'ich würde machen' },
  subj: { de: 'Presente de subjuntivo', hint: 'que + …' },
  subjimp: { de: 'Imperfecto de subjuntivo', hint: 'si + …' },
  imp: { de: 'Imperativo', hint: 'Befehl' },
  impneg: { de: 'Imperativo negativo', hint: 'no + …' },
};

// Stammvokalwechsel
const S = (s) => s.split(' ');
const IE = new Set(S('pensar cerrar empezar comenzar despertar calentar recomendar negar sentar confesar apretar gobernar atravesar temblar perder entender defender encender atender tender extender querer sentir preferir mentir sugerir convertir divertir advertir invertir referir herir hervir arrepentir consentir transferir quebrar fregar regar plegar tropezar descender nevar acertar manifestar adquirir interferir digerir'));
const UE = new Set(S('contar encontrar mostrar recordar soñar volar costar probar acostar almorzar demostrar rogar colgar forzar comprobar aprobar rodar soltar renovar esforzar acordar poder volver mover morir dormir devolver resolver doler llover soler morder envolver promover remover oler cocer torcer jugar consolar apostar tostar reforzar revolver disolver'));
const I = new Set(S('pedir servir seguir repetir vestir medir elegir conseguir corregir despedir impedir perseguir competir rendir freír reír sonreír teñir ceñir reñir concebir derretir investir'));
const ACC = new Set(S('enviar confiar variar fiar guiar esquiar criar espiar ampliar desafiar vaciar enfriar actuar continuar situar evaluar graduar acentuar efectuar perpetuar insinuar desconfiar'));
const NOT_ZC = new Set(S('hacer cocer mecer vencer convencer ejercer torcer satisfacer decir esparcir deshacer rehacer predecir contradecir'));
// Partizipien
const PART = { abrir: 'abierto', cubrir: 'cubierto', descubrir: 'descubierto', escribir: 'escrito', describir: 'descrito', inscribir: 'inscrito', morir: 'muerto', romper: 'roto', volver: 'vuelto', devolver: 'devuelto', envolver: 'envuelto', revolver: 'revuelto', resolver: 'resuelto', disolver: 'disuelto', freír: 'frito', imprimir: 'impreso' };

const IRR = {
  ser: { pres: S('soy eres es somos sois son'), imperf: S('era eras era éramos erais eran'), indef: S('fui fuiste fue fuimos fuisteis fueron'), subj: 'se', tu: 'sé' },
  ir: { pres: S('voy vas va vamos vais van'), imperf: S('iba ibas iba íbamos ibais iban'), indef: S('fui fuiste fue fuimos fuisteis fueron'), subj: 'vay', tu: 've', ger: 'yendo', part: 'ido' },
  estar: { pres: S('estoy estás está estamos estáis están'), strong: 'estuv', subjs: S('esté estés esté estemos estéis estén') },
  haber: { pres: S('he has ha hemos habéis han'), strong: 'hub', fut: 'habr', subj: 'hay' },
  dar: { pres: S('doy das da damos dais dan'), indef: S('di diste dio dimos disteis dieron'), subjs: S('dé des dé demos deis den') },
  ver: { pres: S('veo ves ve vemos veis ven'), imperf: S('veía veías veía veíamos veíais veían'), indef: S('vi viste vio vimos visteis vieron'), subj: 've', part: 'visto' },
  saber: { yo: 'sé', strong: 'sup', fut: 'sabr', subj: 'sep' },
  caber: { yo: 'quepo', strong: 'cup', fut: 'cabr' },
  tener: { yo: 'tengo', pres: S('tengo tienes tiene tenemos tenéis tienen'), strong: 'tuv', fut: 'tendr', tu: 'ten', subj: 'teng' },
  venir: { pres: S('vengo vienes viene venimos venís vienen'), strong: 'vin', fut: 'vendr', tu: 'ven', subj: 'veng', ger: 'viniendo' },
  poner: { yo: 'pongo', strong: 'pus', fut: 'pondr', tu: 'pon', part: 'puesto' },
  hacer: { yo: 'hago', indef: S('hice hiciste hizo hicimos hicisteis hicieron'), fut: 'har', tu: 'haz', part: 'hecho' },
  decir: { pres: S('digo dices dice decimos decís dicen'), strong: 'dij', fut: 'dir', tu: 'di', subj: 'dig', part: 'dicho', ger: 'diciendo' },
  salir: { yo: 'salgo', fut: 'saldr', tu: 'sal' },
  valer: { yo: 'valgo', fut: 'valdr' },
  poder: { strong: 'pud', fut: 'podr', ger: 'pudiendo' },
  querer: { strong: 'quis', fut: 'querr' },
  traer: { yo: 'traigo', strong: 'traj', ger: 'trayendo', part: 'traído' },
  caer: { yo: 'caigo', y: true },
  oír: { pres: S('oigo oyes oye oímos oís oyen'), subj: 'oig', y: true, fut: 'oir', ger: 'oyendo', part: 'oído', tu: 'oye' },
  andar: { strong: 'anduv' },
  conducir: { strong: 'conduj' }, producir: { strong: 'produj' }, reducir: { strong: 'reduj' }, traducir: { strong: 'traduj' }, introducir: { strong: 'introduj' }, deducir: { strong: 'deduj' }, seducir: { strong: 'seduj' },
  reunir: { pres: S('reúno reúnes reúne reunimos reunís reúnen'), subjs: S('reúna reúnas reúna reunamos reunáis reúnan') },
  prohibir: { pres: S('prohíbo prohíbes prohíbe prohibimos prohibís prohíben'), subjs: S('prohíba prohíbas prohíba prohibamos prohibáis prohíban') },
  prever: { pres: S('preveo prevés prevé prevemos prevéis prevén'), imperf: S('preveía preveías preveía preveíamos preveíais preveían'), indef: S('preví previste previó previmos previsteis previeron'), subj: 'preve', part: 'previsto' },
  oler: { pres: S('huelo hueles huele olemos oléis huelen'), subjs: S('huela huelas huela olamos oláis huelan') },
  satisfacer: { yo: 'satisfago', indef: S('satisfice satisficiste satisfizo satisficimos satisficisteis satisficieron'), fut: 'satisfar', part: 'satisfecho', tu: 'satisfaz' },
  adquirir: { pres: S('adquiero adquieres adquiere adquirimos adquirís adquieren'), subjs: S('adquiera adquieras adquiera adquiramos adquiráis adquieran'), noI: true },
};
const reir = (p) => ({ pres: S('ío íes íe eímos eís íen').map((x) => p + x), indef: S('eí eíste io eímos eísteis ieron').map((x) => p + x), subjs: S('ía ías ía iamos iais ían').map((x) => p + x), ger: p + 'iendo', fut: p + 'eir' });
IRR.reír = { ...reir('r'), part: 'reído' }; IRR.sonreír = { ...reir('sonr'), part: 'sonreído' }; IRR.freír = reir('fr');
IRR.sonreír.indef[2] = 'sonrió';

// Verben mit Vorsilbe erben die Formen des Grundverbs
const DERIVED = { tener: S('mantener obtener contener sostener detener retener entretener abstener'), poner: S('componer proponer suponer disponer oponer imponer exponer reponer descomponer posponer'), venir: S('prevenir convenir intervenir provenir'), hacer: S('deshacer rehacer'), traer: S('atraer distraer extraer contraer'), decir: S('contradecir predecir'), caer: S('decaer recaer'), valer: S('equivaler') };
const BASE = new Map();
for (const [b, list] of Object.entries(DERIVED)) for (const v of list) BASE.set(v, b);

const deacc = (s) => s.replace(/[áéíóú]/g, (c) => 'aeiou'['áéíóú'.indexOf(c)]);
const ACCENT = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú' };
const accentLast = (s) => s.replace(/([aeiou])([^aeiou]*)$/, (_, v, r) => ACCENT[v] + r);
/** Letzten Stammvokal tauschen */
const swap = (stem, from, to) => { const i = stem.lastIndexOf(from); return i < 0 ? stem : stem.slice(0, i) + to + stem.slice(i + from.length); };

/** Rechtschreibung am Stammende vor e/i bzw. a/o */
function soften(stem, inf, before) {
  const end = inf.slice(-3);
  if (before === 'e' && inf.endsWith('ar')) {
    if (inf.endsWith('guar')) return stem.slice(0, -1) + 'ü';
    if (end === 'car') return stem.slice(0, -1) + 'qu';
    if (end === 'gar') return stem + 'u';
    if (end === 'zar') return stem.slice(0, -1) + 'c';
  }
  if (before === 'a' && !inf.endsWith('ar')) {
    if (inf.endsWith('guir')) return stem.slice(0, -1);
    if (/g[ei]r$/.test(inf)) return stem.slice(0, -1) + 'j';
    if (/c[ei]r$/.test(inf)) return /[aeiou]cer$|ucir$/.test(inf) && !NOT_ZC.has(inf) ? stem.slice(0, -1) + 'zc' : stem.slice(0, -1) + 'z';
  }
  return stem;
}

const cache = new Map();
/** Alle Formen eines Verbs im Infinitiv (ohne -se) */
export function conjugate(inf) {
  if (cache.has(inf)) return cache.get(inf);
  const base = BASE.get(inf);
  let x = IRR[inf] || {};
  if (base) {
    const pre = inf.slice(0, inf.length - base.length), b = IRR[base];
    x = Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Array.isArray(v) ? v.map((f) => pre + f) : typeof v === 'string' ? pre + v : v]));
    if (x.tu) x.tu = base === 'decir' ? pre + 'dice' : base === 'hacer' ? pre + 'haz' : accentLast(x.tu);
    if (base === 'traer') x.part = pre + 'traído';
    if (base === 'caer') x.part = pre + 'caído';
  }
  const end = deacc(inf.slice(-2)), stem = inf.slice(0, -2), ar = end === 'ar', ir = end === 'ir';
  const uir = /[^gq]uir$/.test(inf);
  const vowel = !ar && !uir && /[aeo]$/.test(stem); // leer, caer, oír
  const ie = IE.has(inf), ue = UE.has(inf), i = I.has(inf);
  const strongStem = ie ? swap(stem, 'e', 'ie') : ue ? (inf === 'jugar' ? 'jueg' : swap(stem, 'o', 'ue')) : i ? swap(stem, 'e', 'i') : ACC.has(inf) ? stem.slice(0, -1) + ACCENT[stem.slice(-1)] : uir ? stem + 'y' : stem;
  const weak = ir && (ie || i) && !x.noI ? swap(stem, 'e', 'i') : ir && ue ? swap(stem, 'o', 'u') : stem; // durmió, pidiendo
  const join = (s, e) => (/ie|ue/.test(s) && s.startsWith('ie') ? 'y' + s.slice(1) : s) + e;

  // Presente
  let pres = x.pres;
  if (!pres) {
    const e = ar ? S('o as a amos áis an') : ir ? S('o es e imos ís en') : S('o es e emos éis en');
    pres = e.map((f, k) => (k === 3 || k === 4 ? stem : strongStem) + f);
    pres[0] = join(soften(strongStem, inf, 'a'), 'o');
    if (x.yo) pres[0] = x.yo;
  }
  // Subjuntivo
  let subj = x.subjs;
  if (!subj) {
    const e = ar ? S('e es e emos éis en') : S('a as a amos áis an');
    if (x.subj || x.yo || (x.pres && pres[0].endsWith('go'))) {
      const s = x.subj || pres[0].slice(0, -1);
      subj = e.map((f) => s + f);
    } else {
      const b = ar ? 'e' : 'a';
      subj = e.map((f, k) => soften(k === 3 || k === 4 ? (ir ? (uir ? stem + 'y' : weak) : stem) : strongStem, inf, b) + f);
    }
  }
  // Indefinido
  let indef = x.indef;
  if (!indef && x.strong) indef = S('e iste o imos isteis').map((f) => x.strong + f).concat(x.strong + (x.strong.endsWith('j') ? 'eron' : 'ieron'));
  if (!indef) {
    if (ar) { indef = S('é aste ó amos asteis aron').map((f) => stem + f); indef[0] = soften(stem, inf, 'e') + 'é'; }
    else if (uir) indef = [stem + 'í', stem + 'iste', stem + 'yó', stem + 'imos', stem + 'isteis', stem + 'yeron'];
    else if (vowel) indef = [stem + 'í', stem + 'íste', stem + 'yó', stem + 'ímos', stem + 'ísteis', stem + 'yeron'];
    else {
      const n = /[ñ]$|ll$/.test(stem); // tiñó, gruñó
      indef = [stem + 'í', stem + 'iste', weak + (n ? 'ó' : 'ió'), stem + 'imos', stem + 'isteis', weak + (n ? 'eron' : 'ieron')];
    }
  }
  const imperf = x.imperf || (ar ? S('aba abas aba ábamos abais aban') : S('ía ías ía íamos íais ían')).map((f) => stem + f);
  const f = x.fut || deacc(inf.slice(-2)) && (stem + end);
  const fut = S('é ás á emos éis án').map((e) => f + e), cond = S('ía ías ía íamos íais ían').map((e) => f + e);
  const root = indef[5].slice(0, -3);
  const im = (r) => [root + r, root + r + 's', root + r, accentLast(root) + r + 'mos', root + r + 'is', root + r + 'n'];
  const ger = x.ger || (ar ? stem + 'ando' : uir || vowel ? stem + 'yendo' : /ñ$|ll$/.test(stem) ? weak + 'endo' : weak + 'iendo');
  const part = x.part || PART[inf] || (ar ? stem + 'ado' : vowel ? stem + 'ído' : stem + 'ido');
  const tu = x.tu || pres[2];
  const out = {
    inf, pres, imperf, indef, fut, cond, subj, subjimp: im('ra'), subjimpSe: im('se'),
    imp: [null, tu, subj[2], null, stem + (ar ? 'ad' : end === 'er' ? 'ed' : /[íi]r$/.test(inf) && vowel ? 'íd' : 'id'), subj[5]],
    impneg: subj.map((s, k) => (k === 0 || k === 3 ? null : s)), ger, part,
  };
  if (inf === 'ir') out.imp[4] = 'id';
  if (inf === 'huir') { out.indef[0] = 'hui'; out.pres[4] = 'huis'; }
  const H = { perf: S('he has ha hemos habéis han'), plus: S('había habías había habíamos habíais habían') };
  out.perf = H.perf.map((a) => `${a} ${part}`); out.plus = H.plus.map((a) => `${a} ${part}`);
  cache.set(inf, out);
  return out;
}

/** Erlaubte Antworten für eine Form */
export function answers(inf, tense, p) {
  const c = conjugate(inf);
  if (tense === 'subjimp') return [c.subjimp[p], c.subjimpSe[p]];
  const old = { hui: 'huí', huis: 'huís', rio: 'rió' }[c[tense][p]]; // ältere Schreibung mit Akzent
  return old ? [c[tense][p], old] : [c[tense][p]];
}
/** Regelhafte Form, um Unregelmäßiges zu erkennen */
const REG = { ar: 'hablar', er: 'comer', ir: 'vivir' };
export function isIrregular(inf, tense, p) {
  const e = deacc(inf.slice(-2)), m = REG[e], a = conjugate(inf)[tense][p], b = conjugate(m)[tense][p];
  if (!a || !b) return false;
  return a !== inf.slice(0, -2) + b.slice(m.length - 2);
}

/** Verben des Trainers mit deutscher Bedeutung, grob nach Häufigkeit */
export const VERBS = `ser sein|estar sein, sich befinden|haber haben (Hilfsverb)|tener haben|hacer machen|poder können|decir sagen|ir gehen|ver sehen|dar geben|saber wissen|querer wollen|llegar ankommen|pasar vorbeigehen, passieren|deber müssen|poner stellen, legen|parecer scheinen|quedar bleiben, übrig sein|creer glauben|hablar sprechen|llevar tragen, bringen|dejar lassen|seguir folgen, weitermachen|encontrar finden|llamar rufen|venir kommen|pensar denken|salir hinausgehen|volver zurückkehren|tomar nehmen|conocer kennen|vivir leben|sentir fühlen|tratar behandeln|mirar anschauen|contar zählen, erzählen|empezar anfangen|esperar warten, hoffen|buscar suchen|entrar eintreten|trabajar arbeiten|escribir schreiben|perder verlieren|producir herstellen|ocurrir geschehen|entender verstehen|pedir bitten|recibir erhalten|recordar sich erinnern|terminar beenden|permitir erlauben|aparecer erscheinen|conseguir erreichen, bekommen|comenzar beginnen|servir dienen|sacar herausnehmen|necesitar brauchen|mantener aufrechterhalten|leer lesen|caer fallen|cambiar ändern|presentar vorstellen|crear schaffen|abrir öffnen|considerar erwägen|oír hören|acabar beenden|convertir verwandeln|ganar gewinnen|traer herbringen|morir sterben|aceptar annehmen|realizar durchführen|suponer annehmen|comprender begreifen|lograr erreichen|explicar erklären|reconocer anerkennen|estudiar studieren|nacer geboren werden|dirigir leiten|correr laufen|pagar bezahlen|ayudar helfen|jugar spielen|cumplir erfüllen|ofrecer anbieten|descubrir entdecken|intentar versuchen|dormir schlafen|elegir wählen|construir bauen|repetir wiederholen|preferir vorziehen|cerrar schließen|mostrar zeigen|soñar träumen|conducir fahren|reducir verringern|traducir übersetzen|proponer vorschlagen|detener anhalten, festnehmen|andar gehen|caber hineinpassen|valer wert sein|huir fliehen|destruir zerstören|incluir einschließen|mentir lügen|sugerir vorschlagen|medir messen|corregir korrigieren|vencer besiegen|convencer überzeugen|coger nehmen|exigir fordern|proteger schützen|enviar schicken|continuar fortsetzen|actuar handeln|reír lachen|prohibir verbieten|resolver lösen|negar leugnen|almorzar zu Mittag essen|atraer anziehen|obtener erhalten|averiguar herausfinden|crecer wachsen`
  .split('|').map((s) => { const k = s.indexOf(' '); return { inf: s.slice(0, k), de: s.slice(k + 1) }; });

const RULE = {
  strong: 'Starkes Indefinido: eigener Stamm, unbetonte Endungen -e, -iste, -o, -imos, -isteis, -(i)eron.',
};
/** Kurze Erklärung zu einer Form */
export function explain(inf, tense, p) {
  const x = IRR[inf] || IRR[BASE.get(inf)];
  if ((tense === 'fut' || tense === 'cond') && x?.fut) return 'Verkürzter Stamm im Futuro und Condicional.';
  if (tense === 'indef') {
    if (x?.strong || inf === 'hacer') return RULE.strong;
    if (inf === 'ser' || inf === 'ir') return 'ser und ir haben dieselben Formen im Indefinido.';
    if ((p === 2 || p === 5) && /ir$/.test(inf) && (IE.has(inf) || UE.has(inf) || I.has(inf))) return 'Verben auf -ir mit Vokalwechsel: in der 3. Person e wird i, o wird u.';
    if (p === 0 && /(car|gar|zar)$/.test(inf)) return 'Schreibung vor e: c wird qu, g wird gu, z wird c.';
    if ((p === 2 || p === 5) && (/uir$/.test(inf) || /[aeo][eií]r$/.test(inf))) return 'Zwischen zwei Vokalen wird i zu y.';
    return p === 0 || p === 2 ? 'Regelmäßig; der Akzent auf der Endung gehört dazu.' : 'Regelmäßige Form.';
  }
  if (tense === 'subjimp') return `Aus „${conjugate(inf).indef[5]}“ ohne -ron gebildet.`;
  if (tense === 'subj' || tense === 'impneg') return x?.subjs || ['ser', 'ir', 'saber', 'haber', 'estar', 'dar'].includes(inf) ? 'Unregelmäßiger Subjuntivo.' : `Aus der yo-Form „${conjugate(inf).pres[0]}“ gebildet.`;
  if (tense === 'perf' || tense === 'plus') return x?.part || PART[inf] ? 'Unregelmäßiges Partizip.' : 'haber + Partizip; das Partizip bleibt unverändert.';
  if (tense === 'imperf') return ['ser', 'ir', 'ver'].includes(inf) ? 'Nur ser, ir und ver sind im Imperfecto unregelmäßig.' : 'Im Imperfecto ist alles regelmäßig: -aba oder -ía.';
  if (tense === 'imp') return p === 4 ? 'vosotros: Infinitiv mit -d statt -r.' : p === 1 ? (x?.tu ? 'Kurzer, unregelmäßiger Imperativ.' : 'tú: wie die 3. Person Präsens.') : 'usted und ustedes nehmen den Subjuntivo.';
  if (p !== 3 && p !== 4 && (IE.has(inf) || UE.has(inf) || I.has(inf))) return 'Vokalwechsel in allen Formen außer nosotros und vosotros.';
  return isIrregular(inf, tense, p) ? 'Unregelmäßige Form.' : 'Regelmäßige Form.';
}

/** Umkehrung: Form -> [{inf, tense, p}] */
export function formIndex(infs) {
  const m = new Map();
  const put = (form, e) => { if (!form) return; const l = m.get(form); if (!l) m.set(form, [e]); else l.push(e); };
  for (const inf of infs) {
    let c; try { c = conjugate(inf); } catch { continue; }
    for (const t of ['pres', 'imperf', 'indef', 'fut', 'cond', 'subj', 'subjimp', 'subjimpSe', 'imp']) c[t].forEach((f, p) => put(f, { inf, tense: t === 'subjimpSe' ? 'subjimp' : t, p }));
    put(c.ger, { inf, tense: 'ger' }); put(c.part, { inf, tense: 'part' });
  }
  return m;
}

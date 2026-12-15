// Prüft die Konjugation: feste Beispiele und Abgleich mit echten Formen (frequency.csv).
// Läuft im Browser: const t = await import('/tools/test_conj.mjs'); t.run(csvText)
import { conjugate, VERBS, formIndex } from '../web/js/core/conj.js';

export function run(csv) {
const out = []; const log = (...a) => out.push(a.join(' '));
let bad = 0;
const eq = (inf, tense, want) => {
  const got = [].concat(conjugate(inf)[tense]).map((x) => x ?? '-').join(' ');
  if (got !== want) { bad++; log(`${inf} ${tense}\n   ist:  ${got}\n   soll: ${want}`); }
};
eq('hablar', 'pres', 'hablo hablas habla hablamos habláis hablan');
eq('comer', 'indef', 'comí comiste comió comimos comisteis comieron');
eq('vivir', 'subj', 'viva vivas viva vivamos viváis vivan');
eq('buscar', 'subj', 'busque busques busque busquemos busquéis busquen');
eq('pagar', 'indef', 'pagué pagaste pagó pagamos pagasteis pagaron');
eq('empezar', 'subj', 'empiece empieces empiece empecemos empecéis empiecen');
eq('jugar', 'pres', 'juego juegas juega jugamos jugáis juegan');
eq('jugar', 'subj', 'juegue juegues juegue juguemos juguéis jueguen');
eq('dormir', 'indef', 'dormí dormiste durmió dormimos dormisteis durmieron');
eq('dormir', 'subj', 'duerma duermas duerma durmamos durmáis duerman');
eq('sentir', 'subj', 'sienta sientas sienta sintamos sintáis sientan');
eq('pedir', 'pres', 'pido pides pide pedimos pedís piden');
eq('pedir', 'ger', 'pidiendo');
eq('seguir', 'pres', 'sigo sigues sigue seguimos seguís siguen');
eq('seguir', 'subj', 'siga sigas siga sigamos sigáis sigan');
eq('elegir', 'pres', 'elijo eliges elige elegimos elegís eligen');
eq('construir', 'pres', 'construyo construyes construye construimos construís construyen');
eq('construir', 'indef', 'construí construiste construyó construimos construisteis construyeron');
eq('construir', 'subj', 'construya construyas construya construyamos construyáis construyan');
eq('leer', 'indef', 'leí leíste leyó leímos leísteis leyeron');
eq('leer', 'subjimp', 'leyera leyeras leyera leyéramos leyerais leyeran');
eq('caer', 'pres', 'caigo caes cae caemos caéis caen');
eq('oír', 'pres', 'oigo oyes oye oímos oís oyen');
eq('oír', 'fut', 'oiré oirás oirá oiremos oiréis oirán');
eq('oír', 'indef', 'oí oíste oyó oímos oísteis oyeron');
eq('oír', 'imp', '- oye oiga - oíd oigan');
eq('reír', 'fut', 'reiré reirás reirá reiremos reiréis reirán');
eq('conocer', 'subj', 'conozca conozcas conozca conozcamos conozcáis conozcan');
eq('conducir', 'indef', 'conduje condujiste condujo condujimos condujisteis condujeron');
eq('conducir', 'subjimp', 'condujera condujeras condujera condujéramos condujerais condujeran');
eq('convencer', 'pres', 'convenzo convences convence convencemos convencéis convencen');
eq('coger', 'subj', 'coja cojas coja cojamos cojáis cojan');
eq('enviar', 'pres', 'envío envías envía enviamos enviáis envían');
eq('continuar', 'subj', 'continúe continúes continúe continuemos continuéis continúen');
eq('averiguar', 'subj', 'averigüe averigües averigüe averigüemos averigüéis averigüen');
eq('mantener', 'imp', '- mantén mantenga - mantened mantengan');
eq('proponer', 'indef', 'propuse propusiste propuso propusimos propusisteis propusieron');
eq('detener', 'fut', 'detendré detendrás detendrá detendremos detendréis detendrán');
eq('hacer', 'subj', 'haga hagas haga hagamos hagáis hagan');
eq('decir', 'subjimp', 'dijera dijeras dijera dijéramos dijerais dijeran');
eq('ir', 'subjimp', 'fuera fueras fuera fuéramos fuerais fueran');
eq('saber', 'subj', 'sepa sepas sepa sepamos sepáis sepan');
eq('querer', 'subj', 'quiera quieras quiera queramos queráis quieran');
eq('poder', 'subj', 'pueda puedas pueda podamos podáis puedan');
eq('ver', 'subj', 'vea veas vea veamos veáis vean');
eq('ser', 'subj', 'sea seas sea seamos seáis sean');
eq('haber', 'subj', 'haya hayas haya hayamos hayáis hayan');
eq('resolver', 'part', 'resuelto'); eq('atraer', 'part', 'atraído'); eq('huir', 'part', 'huido'); eq('traer', 'ger', 'trayendo');
eq('almorzar', 'indef', 'almorcé almorzaste almorzó almorzamos almorzasteis almorzaron');
eq('negar', 'subj', 'niegue niegues niegue neguemos neguéis nieguen');
eq('mentir', 'subjimp', 'mintiera mintieras mintiera mintiéramos mintierais mintieran');
eq('morir', 'part', 'muerto'); eq('caber', 'subj', 'quepa quepas quepa quepamos quepáis quepan');
eq('salir', 'subj', 'salga salgas salga salgamos salgáis salgan');
eq('valer', 'subj', 'valga valgas valga valgamos valgáis valgan');

if (csv) {
  // Häufige echte Formen, die wir nicht erzeugen, weisen auf Fehler hin
  const use = new Map();
  for (const l of csv.split(/\r?\n/)) { const p = l.split(','); if (p[2] === 'v') use.set(p[1], p.slice(4).join(',')); }
  const CLIT = /(me|te|se|lo|la|le|los|las|les|nos|os)$/;
  for (const v of VERBS) {
    const have = new Set(formIndex([v.inf]).keys()); have.add(v.inf);
    const f = new Map((use.get(v.inf) || '').split('|').map((x) => [x.split(':')[1], +x.split(':')[0]]));
    const c = conjugate(v.inf), extra = [c.part.slice(0, -1) + 'a', c.part + 's', c.part.slice(0, -1) + 'as'];
    const miss = [...f].filter(([w, n]) => n > 150 && w && !have.has(w) && !extra.includes(w) && !CLIT.test(w) && !/(ás|és|ís)$/.test(w) && !/[áéí]$/.test(w));
    if (miss.length) log(v.inf, 'nicht erzeugt:', miss.map((m) => m.join(':')).join(' '));
    // Umgekehrt: erzeugte Formen häufiger Verben, die nie vorkommen
    const total = [...f.values()].reduce((a, b) => a + b, 0);
    if (total > 30000) { const un = ['pres', 'indef', 'subj', 'fut'].flatMap((t) => [0, 1, 2, 5].map((p) => c[t][p])).filter((w) => !f.has(w)); if (un.length) log(v.inf, 'nie belegt:', un.join(' ')); }
  }
}
log(bad ? bad + ' Fehler' : 'Konjugation in Ordnung');
return out.join('\n');
}

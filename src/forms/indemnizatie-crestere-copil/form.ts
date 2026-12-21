// Definition of the form: questions, when they are asked, and the PDF field each answer goes to.
// `pdf` names refer to layout.json. `mirror` = take the answer from another question.

import { cnp } from '../../core/validators';
import type { Data, Field, Form, Option, Step, When } from '../../core/types';

const T = (n: number) => `Text${n}`;
const C = (n: number) => `Check Box${n}`;
const opt = (value: string, label: string, box?: number, hint?: string): Option => ({ value, label, hint, pdf: box ? C(box) : undefined });
const nuDa = (nu: number, da: number) => [opt('nu', 'Nu', nu), opt('da', 'Da', da)];

const ACTE_RO = [
  opt('CI', 'CI – carte de identitate'),
  opt('BI', 'BI – buletin de identitate'),
  opt('CIP', 'CIP – carte de identitate provizorie'),
  opt('P', 'P – pașaport'),
];
const ACTE_STRAINI = [
  opt('PST', 'PST – permis de ședere temporară'),
  opt('PSTL', 'PSTL – permis de ședere pe termen lung'),
  opt('DI', 'DI – document de identitate'),
  opt('CR', 'CR – carte de rezidență'),
  opt('CRP', 'CRP – carte de rezidență permanentă'),
];
const CERTIFICAT = opt('CN', 'CN – certificat de naștere');

const JUDETE = ('Alba,Arad,Argeș,Bacău,Bihor,Bistrița-Năsăud,Botoșani,Brașov,Brăila,București,Buzău,Caraș-Severin,Călărași,' +
  'Cluj,Constanța,Covasna,Dâmbovița,Dolj,Galați,Giurgiu,Gorj,Harghita,Hunedoara,Ialomița,Iași,Ilfov,Maramureș,Mehedinți,' +
  'Mureș,Neamț,Olt,Prahova,Satu Mare,Sălaj,Sibiu,Suceava,Teleorman,Timiș,Tulcea,Vaslui,Vâlcea,Vrancea').split(',');

const PERIOADE = [
  'Indemnizație de șomaj sau stagiu de cotizare în concedieri colective',
  'În evidența AJOFM/AMOFM, în vederea acordării șomajului',
  'Concedii și indemnizații de asigurări sociale de sănătate (OUG 158/2005)',
  'Concedii medicale pentru accidente de muncă sau boli profesionale (Legea 346/2002)',
  'Pensie de invaliditate',
  'Întreruperea temporară a activității din inițiativa angajatorului',
  'Concediu și indemnizație lunară pentru creșterea copilului',
  'Concediu și indemnizație pentru copilul cu handicap',
  'Concediu fără plată pentru creșterea copilului',
  'Cel mult 3 luni între două contracte de muncă pe durată determinată',
  'Însoțirea soțului/soției în misiune permanentă în străinătate',
  'Serviciu militar voluntar, concentrare, mobilizare sau prizonierat',
  'Cursuri de zi: preuniversitar, universitar, master sau postuniversitar',
  'Doctorand',
  'Între două forme de învățământ preuniversitar, în același an',
  'Între absolvirea liceului și începerea facultății, în același an',
  'Între două forme de învățământ universitar, în același an',
  'Între studii universitare/master și o altă formă universitară, în același an',
  'Între două forme de învățământ postuniversitar, în același an',
  '60 de zile de la finalizarea studiilor, în vederea angajării sau șomajului',
  'Concediu fără plată pentru formare profesională',
  'Între absolvirea medicinei și începerea primului rezidențiat',
  'Indemnizație acordată în contextul COVID-19 (OUG 30/2020, OUG 132/2020)',
].map((label, i) => {
  const code = String(i + 1).padStart(2, '0');
  return opt(code, `${code} – ${label}`);
});

const always: When = () => true;
const and = (...fns: When[]): When => (d) => fns.every((f) => f(d));
const has = (d: Data, key: string, value: string) => (d[key] ?? []).includes(value);

/** Apply a common `show` and per-key mirror to a list of fields. */
const only = (when: When, fields: Field[]): Field[] => fields.map((f): Field => ({ ...f, show: f.show ? and(when, f.show) : when }));
const mirrorFrom = (when: When, from: string, to: RegExp, fields: Field[]): Field[] =>
  fields.map((f) => ({ ...f, mirror: { when, key: f.key.replace(to, from) } }));

const self: When = (d) => d.calitate === 'indreptatit';
const notSelf: When = (d) => Boolean(d.calitate) && !self(d);
/** Chapter C is only for applicants acting for someone else, unless the user asks for a copy of A. */
const copyToC: When = (d) => self(d) && Boolean(d.copiazaC);
const other: When = (d) => d.altParinte === 'da';
const cFields = (fields: Field[]) => only(notSelf, mirrorFrom(copyToC, 'a', /^c/, fields));

/** A Nu/Da pair on paper that we ask as one tick in a checklist. No tick on paper until the list is answered. */
const fromList = (key: string, label: string, list: string, item: string, nu: number, da: number, applies = always): Field => ({
  key, label, type: 'choice', options: nuDa(nu, da),
  derive: { when: always, get: (d) => (applies(d) && d[list]?.length ? (has(d, list, item) ? 'da' : 'nu') : undefined) },
});

const surname = (d: Data, v: string): Record<string, string> =>
  self(d) ? Object.fromEntries([1, 2, 3, 4].map((i) => [`copil${i}_nume`, v])) : {};

// ---- An adult. Order follows the Romanian identity card. `t` = number of the first PDF text field.

const identity = (p: string, t: number, boxes: [number, number], country: Field['pdf']): Field[] => [
  { key: `${p}_nume`, label: 'Nume', w: 3, req: true, pdf: T(t), auto: 'family-name', fills: p === 'a' ? (v, d) => surname(d, v) : undefined },
  { key: `${p}_prenume`, label: 'Prenume', w: 3, req: true, pdf: T(t + 1), auto: 'given-name' },
  { key: `${p}_cet`, label: 'Cetățenie', type: 'choice', req: true, options: [opt('ro', 'Română', boxes[0]), opt('alta', 'Altă țară', boxes[1])] },
  { key: `${p}_tara`, label: 'Țara', req: true, pdf: country, show: (d) => d[`${p}_cet`] === 'alta' },
];
const idCard = (p: string, t: number): Field[] => [
  { key: `${p}_cnp`, label: 'CNP', req: (d) => d[`${p}_cet`] !== 'alta', check: 'cnp', numeric: true, pdf: T(t) },
  { key: `${p}_act`, label: 'Tipul actului', type: 'select', req: true, pdf: T(t + 1), groups: [['Cetățeni români', ACTE_RO], ['Cetățeni străini sau apatrizi', ACTE_STRAINI]] },
  { key: `${p}_seria`, label: 'Seria', w: 2, req: (d) => ['CI', 'BI'].includes(d[`${p}_act`]), pdf: T(t + 2), hint: 'Ex.: MZ' },
  { key: `${p}_nr`, label: 'Numărul', w: 4, req: true, pdf: T(t + 3), hint: 'Ex.: 123456' },
  { key: `${p}_eliberat`, label: 'Emis de', w: 3, req: true, pdf: T(t + 4), hint: 'Ex.: SPCLEP Iași' },
  { key: `${p}_data`, label: 'Data emiterii', type: 'date', w: 3, req: true, pdf: T(t + 5), hint: 'Pe buletin: prima dată de la „Valabilitate”' },
];
const inBucuresti = (k: string): When => (d) => /^bucure/i.test(`${d[`${k}_jud`] ?? ''}`.trim()) || /^bucure/i.test(`${d[`${k}_loc`] ?? ''}`.trim());
const address = (k: string, t: number, [loc, jud] = [t + 6, t + 7]): Field[] => [
  { key: `${k}_jud`, label: 'Județul', w: 3, req: true, pdf: T(jud), suggest: JUDETE },
  { key: `${k}_loc`, label: 'Localitatea', w: 3, req: true, pdf: T(loc) },
  { key: `${k}_sector`, label: 'Sectorul', w: 3, req: true, check: 'sector', numeric: true, pdf: T(t + 5), show: inBucuresti(k) },
  { key: `${k}_str`, label: 'Strada', w: 4, req: true, pdf: T(t), auto: 'address-line1' },
  { key: `${k}_nr`, label: 'Nr.', w: 2, pdf: T(t + 1) },
  { key: `${k}_bl`, label: 'Bloc', w: 2, pdf: T(t + 2) },
  { key: `${k}_sc`, label: 'Scara', w: 2, pdf: T(t + 3) },
  { key: `${k}_ap`, label: 'Apart.', w: 2, pdf: T(t + 4) },
];
const contact = (p: string, t: number): Field[] => [
  { key: `${p}_mobil`, label: 'Telefon mobil', req: p === 'a', check: 'phone', tel: true, pdf: T(t + 1), auto: 'tel' },
  { key: `${p}_mail`, label: 'E-mail', check: 'email', pdf: T(t + 3), auto: 'email' },
];
/** Landline and fax: on paper, but few people have them. */
const moreContact = (p: string, t: number): Field[] => [
  { key: `${p}_altTel`, type: 'check', label: 'Am și telefon fix sau fax' },
  { key: `${p}_tel`, label: 'Telefon fix', w: 3, check: 'phone', tel: true, pdf: T(t), show: (d) => Boolean(d[`${p}_altTel`]) },
  { key: `${p}_fax`, label: 'Fax', w: 3, check: 'phone', tel: true, pdf: T(t + 2), show: (d) => Boolean(d[`${p}_altTel`]) },
];
const abroadPlace = (p: string, t: number, show: When): Field[] => only(show, [
  { key: `${p}_afaraH`, type: 'heading', label: 'Locuința din străinătate' },
  { key: `${p}_afaraLoc`, label: 'Localitatea', w: 3, req: true, pdf: T(t) },
  { key: `${p}_afaraTara`, label: 'Țara', w: 3, req: true, pdf: T(t + 1) },
]);

// ---- Work history

const period = (k: string, from: number, to: number, show = always): Field[] => [
  { key: `${k}_de`, label: 'De la', type: 'date', w: 3, req: true, pdf: T(from), show },
  { key: `${k}_pana`, label: 'Până la', type: 'date', w: 3, req: true, pdf: T(to), show, notBefore: `${k}_de` },
];
/** Newest birth date (ISO) among the children, read from their CNPs. */
function birthDate(d: Data): string | undefined {
  const dates = [1, 2, 3, 4].slice(0, Number(d.nrCopii || 1)).map((i) => String(d[`copil${i}_cnp`] ?? ''));
  if (!dates.every((c) => /^[56]\d{12}$/.test(c) && !cnp(c))) return undefined;
  return dates.map((c) => `20${c.slice(1, 3)}-${c.slice(3, 5)}-${c.slice(5, 7)}`).sort().at(-1);
}
/** The given number of years ending the day before the birth. */
function yearsBefore(d: Data, years: number): [string, string] | undefined {
  const born = birthDate(d);
  if (!born) return undefined;
  const from = new Date(`${born}T00:00:00Z`);
  from.setUTCFullYear(from.getUTCFullYear() - years);
  const to = new Date(`${born}T00:00:00Z`);
  to.setUTCDate(to.getUTCDate() - 1);
  return [from.toISOString().slice(0, 10), to.toISOString().slice(0, 10)];
}
const ro = (iso: string) => iso.split('-').reverse().join('.');
const windowNote = (key: string): Field => ({
  key, type: 'note', label: '', show: (d) => Boolean(birthDate(d)),
  text: (d) => `Contează doar cei 2 ani dinaintea nașterii: ${yearsBefore(d, 2)!.map(ro).join(' – ')}.`,
});
/** A period with a one-tap "last 12 months before the birth". */
const yearPeriod = (k: string, from: number, to: number, show: When): Field[] => [
  { key: `${k}_12`, type: 'quick', label: 'Ultimele 12 luni înainte de naștere', show: and(show, (d) => Boolean(birthDate(d))),
    set: (d) => { const [de, pana] = yearsBefore(d, 1)!; return { [`${k}_de`]: de, [`${k}_pana`]: pana }; } },
  { key: `${k}_12n`, type: 'note', label: 'După ce scrieți CNP-ul copilului, puteți alege aici ultimele 12 luni dintr-o apăsare.', show: and(show, (d) => !birthDate(d)) },
  ...period(k, from, to, show),
];

const worked = (p: string, [nu, da, inRo, inUe]: [number, number, number, number], t: number): Field[] => {
  const place = (where: string, title: string, from: number): Field[] => {
    const here: When = (d) => d[`${p}_lucrat`] === 'da' && has(d, `${p}_unde`, where);
    return [{ key: `${p}_${where}_h`, type: 'heading', label: title, show: here }, ...yearPeriod(`${p}_${where}`, from, from + 1, here)];
  };
  return [
    { key: `${p}_lucrat`, label: `${p === 'd' ? 'Ați' : 'A'} lucrat cel puțin 12 luni la rând în cei 2 ani dinaintea nașterii copilului?`, type: 'choice', req: true, options: nuDa(nu, da) },
    { key: `${p}_unde`, label: 'Unde?', type: 'multi', req: true, show: (d) => d[`${p}_lucrat`] === 'da', options: [opt('ro', 'În România', inRo), opt('ue', 'În UE, SEE sau Elveția', inUe)] },
    ...place('ro', 'Perioada lucrată în România', t),
    ...place('ue', 'Perioada lucrată în UE, SEE sau Elveția', t + 2),
  ];
};
const assimilated = (p: string, [nu, da]: [number, number], t: number, rows: number): Field[] => [
  { key: `${p}_asim`, label: `${p === 'd' ? 'Ați' : 'A'} avut 12 luni la rând de șomaj, concediu medical, concediu de creștere a copilului, studii la zi sau altă perioadă asimilată?`, type: 'choice', req: true, options: nuDa(nu, da), hint: 'Tot în cei 2 ani dinaintea nașterii. Formularul le numește „perioade asimilate”.' },
  ...Array.from({ length: rows }, (_, i): Field[] => {
    const k = `${p}_asim${i + 1}`;
    const show = (d: Data) => d[`${p}_asim`] === 'da' && (i === 0 || Boolean(d[`${p}_asim${i}_cod`]));
    return [
      { key: `${k}_cod`, label: i ? 'Încă o perioadă (opțional)' : 'Ce fel de perioadă?', type: 'select', req: i === 0, groups: [['Conform anexei', PERIOADE]], pdf: T(t + i * 3), show },
      ...(i === 0 ? yearPeriod(k, t + 1, t + 2, show) : period(k, t + i * 3 + 1, t + i * 3 + 2, and(show, (d) => Boolean(d[`${k}_cod`])))),
    ];
  }).flat(),
];

// ---- Children

const childStep = (i: number): Step => {
  const t = 71 + (i - 1) * 6;
  const c = 49 + (i - 1) * 8;
  const p = `copil${i}`;
  return {
    group: 'Copilul', title: i === 1 ? 'Datele copilului' : `Datele copilului ${i}`,
    intro: 'Le găsiți în certificatul de naștere.',
    show: (d) => i <= Number(d.nrCopii || 1),
    sections: [{ fields: only((d) => i <= Number(d.nrCopii || 1), [
      { key: `${p}_nume`, label: 'Nume', w: 3, req: true, pdf: T(t) },
      { key: `${p}_prenume`, label: 'Prenume', w: 3, req: true, pdf: T(t + 1) },
      { key: `${p}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: T(t + 2) },
      { key: `${p}_act`, label: 'Tipul actului', type: 'select', req: true, pdf: T(t + 3), groups: [['Cel mai des', [CERTIFICAT]], ['Cetățeni români', ACTE_RO], ['Cetățeni străini sau apatrizi', ACTE_STRAINI]] },
      { key: `${p}_seria`, label: 'Seria', w: 2, pdf: T(t + 4) },
      { key: `${p}_nr`, label: 'Numărul', w: 4, req: true, pdf: T(t + 5) },
      { key: `${p}_calitate`, label: 'Persoana care cere dreptul este', type: 'select', req: true,
        options: [opt('parinte', 'Părinte', c), opt('adoptiv', 'Părinte adoptiv', c + 4), opt('tutore', 'Tutore', c + 2),
          opt('incredintare', 'Persoană care are copilul în încredințare', c + 1), opt('plasament', 'Persoană care are copilul în plasament', c + 3),
          opt('urgenta', 'Persoană care are copilul în plasament în regim de urgență', c + 5)] },
      { key: `${p}_diz`, label: 'Copilul are certificat de handicap?', type: 'choice', req: true, options: nuDa(c + 6, c + 7) },
    ]) }],
  };
};

const BENEFICII = [
  { k: 'mat', box: 84, t: 98, label: 'Indemnizație de maternitate' },
  { k: 'cic', box: 85, t: 100, label: 'Indemnizație de creștere a copilului' },
  { k: 'stim', box: 86, t: 102, label: 'Stimulent lunar / de inserție' },
  { k: 'lun', box: 87, t: 104, label: 'Indemnizație lunară' },
  { k: 'spr', box: 88, t: 106, label: 'Sprijin lunar' },
];

/** Bank codes inside a Romanian IBAN. Unknown ones are simply typed by the user. */
const BANCI: Record<string, string> = {
  BTRL: 'Banca Transilvania', RNCB: 'BCR', BRDE: 'BRD', INGB: 'ING Bank', RZBR: 'Raiffeisen Bank', BACX: 'UniCredit Bank',
  CECE: 'CEC Bank', UGBI: 'Garanti BBVA', REVO: 'Revolut Bank', BREL: 'Libra Internet Bank',
};

const studies = (key: string, label: string, show: When, boxes?: number[]): Field => ({
  key, label, type: 'choice', req: true, show,
  options: ['Fără studii', 'Generale', 'Medii', 'Superioare'].map((l, i) => opt(l, l, boxes?.[i])),
});

const form: Form = {
  id: 'indemnizatie-crestere-copil-2',
  title: 'Cerere pentru indemnizația de creștere a copilului',
  prepare: ['actul dvs. de identitate', 'certificatul de naștere al copilului', 'IBAN-ul, dacă vreți banii în cont', 'actul de identitate al celuilalt părinte, dacă dă și el declarația'],
  fileName: (d) => ['cerere-indemnizatie', d.a_nume, d.a_prenume].filter(Boolean).join('-'),
  defaults: () => {
    const now = new Date();
    const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const children = Object.fromEntries([1, 2, 3, 4].flatMap((i) => [[`copil${i}_act`, 'CN'], [`copil${i}_calitate`, 'parinte']]));
    return { ...children, a_cet: 'ro', a_act: 'CI', a_same: true, c_cet: 'ro', c_act: 'CI', c_same: true, z_cet: 'ro', z_act: 'CI',
      z_caSolicitant: true, z_same: true, nrCopii: '1', titularEu: true, dataSemnarii: today };
  },
  steps: [
    {
      group: 'Despre dvs.', title: 'Pentru cine depuneți cererea?',
      sections: [{ fields: [
        { key: 'calitate', type: 'choice', label: 'Depun cererea', req: true, options: [
          opt('indreptatit', 'Pentru mine', 5, 'Eu voi primi indemnizația. Formularul spune „persoană îndreptățită”.'),
          opt('reprezentant', 'Pentru altcineva, ca reprezentant legal', 6),
          opt('mandatar', 'Pentru altcineva, ca mandatar', 7, 'Am împuternicire să depun cererea.')] }] }],
    },
    {
      group: 'Despre dvs.', title: 'Cum vă numiți?', intro: 'Exact ca în buletin.',
      sections: [{ fields: identity('a', 1, [1, 2], { page: 0, x: 350, y: 461, w: 164 }) }], // no PDF input for this dotted line
    },
    {
      group: 'Despre dvs.', title: 'Datele din buletin',
      sections: [{ fields: idCard('a', 3) }],
    },
    {
      group: 'Despre dvs.', title: 'Unde locuiți?', intro: 'Adresa din buletin.',
      sections: [
        { fields: [...address('a2', 9), { key: 'a_same', type: 'check', label: 'Locuiesc și primesc corespondența la această adresă' }] },
        { title: 'Adresa la care locuiți sau primiți corespondența', fields: mirrorFrom((d) => d.a_same, 'a2', /^a4/, address('a4', 19, [152, 153])) },
      ],
    },
    {
      group: 'Despre dvs.', title: 'Cum vă putem contacta?', intro: 'Instituția vă caută aici dacă lipsește ceva din dosar.',
      sections: [{ fields: [...contact('a', 25), ...moreContact('a', 25),
        // Applying for yourself: asked in "Situații mai rare".
        { key: 'a_afara', label: 'Locuiți de obicei în afara României?', type: 'choice', req: true, show: notSelf, options: nuDa(3, 4),
          derive: { when: (d) => !notSelf(d), get: (d) => (d.rare?.length ? (has(d, 'rare', 'afara') ? 'da' : 'nu') : undefined) } },
        ...only(notSelf, abroadPlace('a_n', 17, (d) => d.a_afara === 'da')).map((f) => ({ ...f, pdf: undefined }))] }],
    },

    {
      group: 'Persoana reprezentată', title: 'Cum se numește persoana pe care o reprezentați?', intro: 'Persoana care va primi indemnizația, exact ca în actul de identitate.', show: notSelf,
      sections: [{ fields: cFields(identity('c', 29, [8, 9], T(31))) }],
    },
    { group: 'Persoana reprezentată', title: 'Actul ei de identitate', show: notSelf, sections: [{ fields: cFields(idCard('c', 32)) }] },
    {
      group: 'Persoana reprezentată', title: 'Unde locuiește?', intro: 'Adresa din actul de identitate.', show: notSelf,
      sections: [
        { fields: [...cFields(address('c2', 38)), { key: 'c_same', type: 'check', show: notSelf, label: 'Locuiește și primește corespondența la această adresă' }] },
        { title: 'Adresa la care locuiește sau primește corespondența', fields: address('c4', 48).map((f) => ({ ...f,
          show: f.show ? and(notSelf, f.show) : notSelf,
          // Copy of the applicant's A4, or this person's own C2 when both addresses match.
          mirror: { when: (d: Data) => copyToC(d) || (notSelf(d) && d.c_same), key: (d: Data) => f.key.replace('c4', copyToC(d) ? 'a4' : 'c2') } })) },
      ],
    },
    {
      group: 'Persoana reprezentată', title: 'Contact și studii', show: notSelf,
      sections: [{ fields: [
        ...cFields([...contact('c', 56), ...moreContact('c', 56)]),
        { ...studies('studii', 'Ultimele studii absolvite', notSelf, [12, 13, 14, 15]), mirror: { when: copyToC, key: 'studii_c' } },
        { key: 'c_diz', type: 'choice', label: 'Este persoană cu dizabilitate?', req: true, show: notSelf, options: nuDa(16, 17), mirror: { when: copyToC, key: 'diz_c' } }] }],
    },

    {
      group: 'Copilul', title: 'Ce doriți să cereți?', intro: 'Puteți alege mai multe.',
      sections: [{ fields: [
        { key: 'drepturi', type: 'multi', label: 'Cer', req: true, options: [
          opt('2ani', 'Indemnizația de creștere a copilului, până la 2 ani', 41),
          opt('aloc', 'Alocația de stat pentru copii', 48, 'Se poate cere odată cu indemnizația, în aceeași cerere.'),
          opt('stim', 'Stimulentul de inserție', 43),
          opt('3ani', 'Indemnizația de creștere, până la 3 ani', 42, 'Pentru copilul cu dizabilitate.'),
          opt('i37', 'Indemnizația lunară, între 3 și 7 ani', 44, 'Pentru copilul cu dizabilitate.'),
          opt('redus', 'Indemnizația lunară pentru program de lucru redus', 45),
          opt('s03', 'Sprijinul lunar pentru îngrijire, 0 – 3(2) ani', 46),
          opt('s37', 'Sprijinul lunar pentru îngrijire, 3(2) – 7 ani', 47)] },
        { key: 'nrCopii', type: 'choice', label: 'Pentru câți copii?', req: true, options: ['1', '2', '3', '4'].map((n) => opt(n, n)) }] }],
    },
    childStep(1), childStep(2), childStep(3), childStep(4),

    {
      group: 'Munca', title: 'Cu ce vă ocupați?', intro: 'Dacă depuneți cererea pentru altcineva, răspundeți pentru acea persoană.',
      sections: [{ fields: [
        { key: 'ocupatie', type: 'multi', label: 'Bifați tot ce se potrivește', req: true, options: [
          opt('salariat', 'Salariat', 22), opt('independent', 'Independent', 21), opt('student', 'Student', 19), opt('elev', 'Elev', 18),
          opt('somer', 'Șomer', 23), opt('casnic', 'Casnic(ă)', 27), opt('fara', 'Fără loc de muncă', 26), opt('agricol', 'Lucrător agricol', 20),
          opt('ocazional', 'Lucrător ocazional', 24), opt('pensionar', 'Pensionar', 25), opt('altele', 'Altceva', 28)] },
        { key: 'ocupatieAlta', label: 'Ce anume?', req: true, pdf: T(60), show: (d) => has(d, 'ocupatie', 'altele') }] }],
    },
    {
      group: 'Munca', title: 'Înainte de nașterea copilului', intro: 'De aceste răspunsuri depinde dreptul la indemnizație.',
      sections: [
        { fields: [windowNote('n1'), ...worked('d', [31, 32, 33, 34], 61),
          { key: 'venituri', type: 'multi', label: 'Ce venituri au fost în cele 12 luni?', req: true, show: (d) => d.d_lucrat === 'da', options: [
            opt('sal', 'Salariu', 35, 'Sau venituri asimilate salariilor.'), opt('ind', 'Activități independente', 36, 'De exemplu PFA.'),
            opt('agr', 'Agricultură, silvicultură, piscicultură', 37), opt('asim', 'Venituri din perioade asimilate', 38)] }] },
        { fields: assimilated('d', [39, 40], 65, 2) },
      ],
    },

    {
      group: 'Situații mai rare', title: 'Se aplică ceva din lista de mai jos?', intro: 'Pentru cei mai mulți răspunsul este „Nimic din listă”. Dacă depuneți cererea pentru altcineva, răspundeți pentru acea persoană.',
      sections: [
        { fields: [
          { key: 'rare', type: 'multi', label: 'Persoana care va primi indemnizația', req: true, options: [
            { ...opt('niciuna', 'Nimic din listă'), exclusive: true },
            opt('primit', 'A mai primit indemnizații pentru copii', undefined, 'Maternitate, creșterea copilului, stimulent, sprijin lunar.'),
            opt('afara', 'Locuiește de obicei în afara României'),
            opt('munca', 'Lucrează în afara României'),
            opt('asistent', 'Este asistent personal', undefined, 'Al unei persoane cu handicap grav.'),
            opt('art42', 'Primește indemnizația de la art. 42 din Legea 448/2006', undefined, 'Se acordă în locul unui asistent personal.')] },
          fromList('c_afara', 'Reședința în străinătate', 'rare', 'afara', 10, 11, (d) => notSelf(d) || copyToC(d)),
          fromList('d_afara', 'Lucrează în străinătate', 'rare', 'munca', 29, 30),
          fromList('asistent', 'Asistent personal', 'rare', 'asistent', 91, 90),
          fromList('art42', 'Indemnizația art. 42', 'rare', 'art42', 93, 92),
          ...abroadPlace('r', 0, (d) => has(d, 'rare', 'afara')).map((f) => ({ ...f, pdf: undefined })),
          { key: 'gTip', type: 'multi', label: 'Ce a mai primit?', req: true, show: (d) => has(d, 'rare', 'primit'), options: BENEFICII.map((b) => opt(b.k, b.label, b.box)) },
          ...BENEFICII.flatMap((b) => only((d) => has(d, 'rare', 'primit') && has(d, 'gTip', b.k), [
            { key: `g_${b.k}_t`, type: 'heading', label: b.label }, ...period(`g_${b.k}`, b.t, b.t + 1)])),
          { key: 'g', label: 'Fără beneficii anterioare', type: 'choice', options: [opt('nu', 'Nu', 89)],
            derive: { when: always, get: (d) => (d.rare?.length && !has(d, 'rare', 'primit') ? 'nu' : undefined) } },
          // Where on paper the address abroad goes: A3 for the applicant, C3 for the person they act for.
          ...(['Loc', 'Tara'] as const).flatMap((part, i): Field[] => [
            { key: `a_afara${part}`, label: 'Reședința în străinătate (A3)', pdf: T(17 + i), derive: { when: always, get: (d) =>
              (self(d) ? (has(d, 'rare', 'afara') ? d[`r_afara${part}`] : undefined) : d.a_afara === 'da' ? d[`a_n_afara${part}`] : undefined) } },
            { key: `c_afara${part}`, label: 'Reședința în străinătate (C3)', pdf: T(46 + i), derive: { when: always, get: (d) =>
              ((notSelf(d) || copyToC(d)) && has(d, 'rare', 'afara') ? d[`r_afara${part}`] : undefined) } }]),
        ] },
      ],
    },

    {
      group: 'Plata', title: 'Cum doriți să primiți banii?',
      sections: [{ fields: [
        { key: 'plata', type: 'choice', label: 'Doresc banii', req: true, options: [opt('cont', 'În cont bancar', 82), opt('posta', 'Prin mandat poștal', 81), opt('altele', 'Altfel', 83)] },
        ...only((d) => d.plata === 'cont', [
          { key: 'iban', label: 'IBAN', req: true, check: 'iban', pdf: T(96), hint: 'Îl găsiți în aplicația băncii. Începe cu RO.',
            fills: (v: string) => ({ banca: BANCI[v.replace(/\s/g, '').slice(4, 8).toUpperCase()] ?? '' }) },
          { key: 'banca', label: 'Banca', req: true, pdf: T(97) },
          { key: 'titularEu', type: 'check', label: 'Contul este pe numele meu' },
          { key: 'titular', label: 'Pe numele cui este contul?', req: true, pdf: T(95),
            derive: { when: (d: Data) => d.plata === 'cont' && d.titularEu, get: (d: Data) => [d.a_nume, d.a_prenume].filter(Boolean).join(' ') || undefined } }]),
        // The template has no input for this dotted line, so its position is given directly.
        { key: 'plataAlta', label: 'Cum anume?', req: true, show: (d) => d.plata === 'altele', pdf: { page: 3, x: 94, y: 719, w: 392 } }] }],
    },

    {
      group: 'Celălalt părinte', title: 'Declarația celuilalt părinte',
      intro: 'Formularul are o pagină pentru soțul sau soția persoanei care primește indemnizația.',
      sections: [{ fields: [
        { key: 'altParinte', type: 'choice', label: 'Completați și această pagină?', req: true, options: [opt('da', 'Da'), opt('nu', 'Nu', undefined, 'Pagina rămâne goală.')] },
        ...only(other, identity('z', 109, [94, 95], T(111)))] }],
    },
    { group: 'Celălalt părinte', title: 'Buletinul celuilalt părinte', show: other, sections: [{ fields: only(other, idCard('z', 112)) }] },
    {
      group: 'Celălalt părinte', title: 'Adresă și contact', show: other,
      sections: [
        { fields: [
          { key: 'z_caSolicitant', type: 'check', show: other, label: 'Are în buletin aceeași adresă ca mine' },
          ...only(other, mirrorFrom((d) => other(d) && d.z_caSolicitant, 'a2', /^z2/, address('z2', 118))),
          { key: 'z_same', type: 'check', show: other, label: 'Locuiește la adresa din buletin' }] },
        { title: 'Adresa la care locuiește sau primește corespondența', fields: only(other, mirrorFrom((d) => other(d) && d.z_same, 'z2', /^z3/, address('z3', 126))) },
        { fields: only(other, [...contact('z', 134), ...moreContact('z', 134)]) },
      ],
    },
    {
      group: 'Celălalt părinte', title: 'Munca celuilalt părinte', show: other,
      sections: [
        { fields: only(other, [
          { key: 'z_rare', type: 'multi', label: 'Se aplică ceva din lista de mai jos?', req: true, options: [
            { ...opt('niciuna', 'Nimic din listă'), exclusive: true },
            opt('afara', 'Locuiește de obicei în afara României'), opt('munca', 'Lucrează în afara României'),
            opt('benef', 'Primește indemnizație pentru creșterea copilului sau stimulent')] },
          windowNote('n2'), ...worked('z', [100, 101, 102, 103], 138)]) },
        { fields: [...only(other, assimilated('z', [104, 105], 142, 3)),
          fromList('z_afara', 'Reședința în străinătate', 'z_rare', 'afara', 96, 97, other),
          fromList('z_lucreazaAfara', 'Lucrează în străinătate', 'z_rare', 'munca', 98, 99, other),
          fromList('z_benef', 'Primește indemnizație', 'z_rare', 'benef', 106, 107, other)] },
      ],
    },

    {
      group: 'Gata', title: 'Descărcați cererea', final: true,
      sections: [{ title: 'Ultimele detalii', fields: [
        { key: 'dataSemnarii', type: 'date', long: true, label: 'Data semnării', req: true, pdf: T(108) },
        { key: 'z_dataSemnarii', type: 'date', long: true, label: 'Data semnării', pdf: T(151), mirror: { when: other, key: 'dataSemnarii' }, show: () => false },
        { key: 'copiazaC', type: 'check', show: self, label: 'Instituția îmi cere completat și capitolul C', hint: 'De obicei rămâne gol când cereți pentru dvs. Dacă bifați, îl completăm cu datele deja introduse.' },
        studies('studii_c', 'Ultimele studii absolvite', copyToC),
        { key: 'diz_c', type: 'choice', label: 'Aveți o dizabilitate?', req: true, show: copyToC, options: [opt('nu', 'Nu'), opt('da', 'Da')] }] }],
    },
  ],
  /** Attachments that the form itself asks for, given the answers. */
  attachments: (d) => {
    const list = [];
    const jobs = (d.ocupatie ?? []).filter((o: string) => ['elev', 'student', 'salariat', 'somer', 'pensionar'].includes(o));
    if (jobs.length) list.push('Adeverință privind situația profesională, de la unitatea școlară, angajator sau organele competente');
    if (d.d_lucrat === 'da') list.push('Adeverință de la angajator pentru cele 12 luni lucrate, cu CUI-ul pentru România');
    if ((notSelf(d) ? d.c_diz : copyToC(d) && d.diz_c) === 'da') list.push('Acte doveditoare pentru dizabilitatea persoanei îndreptățite: mandat poștal, extras de cont, decizie sau adeverință');
    for (let i = 1; i <= Number(d.nrCopii || 1); i++) {
      if (d[`copil${i}_diz`] === 'da') list.push(`Copie după certificatul de încadrare în grad de handicap pentru copilul ${i}`);
    }
    return list;
  },
};

export default form;

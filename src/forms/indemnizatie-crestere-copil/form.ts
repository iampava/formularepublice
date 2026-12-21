// Definition of the form: questions, when they are asked, and the PDF field each answer goes to.
// `pdf` names refer to layout.json. `mirror` = take the answer from another question.

import type { Data, Field, Form, Option, Section, When } from '../../core/types';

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

/** Apply a common `show` and per-key mirror to a list of fields. */
const only = (when: When, fields: Field[]): Field[] => fields.map((f): Field => ({ ...f, show: f.show ? and(when, f.show) : when }));
const mirrorFrom = (when: When, from: string, to: RegExp, fields: Field[]): Field[] =>
  fields.map((f) => ({ ...f, mirror: { when, key: f.key.replace(to, from) } }));

/** Name, citizenship, id document. `t` = number of the first PDF text field. */
const person = (p: string, t: number, [roBox, otherBox]: [number, number]): Field[] => [
  { key: `${p}_nume`, label: 'Nume', w: 3, req: true, pdf: T(t), auto: 'family-name' },
  { key: `${p}_prenume`, label: 'Prenume', w: 3, req: true, pdf: T(t + 1), auto: 'given-name' },
  { key: `${p}_cet`, label: 'Cetățenie', type: 'choice', w: 3, req: true, options: [opt('ro', 'Română', roBox), opt('alta', 'Altă țară', otherBox)] },
];
// Page 1 has no input for the country's dotted line, so `a` overrides `pdf` with a position.
const country = (p: string, n: number): Field => ({ key: `${p}_tara`, label: 'Țara de cetățenie', w: 3, req: true, pdf: T(n), show: (d) => d[`${p}_cet`] === 'alta' });
const idDoc = (p: string, t: number): Field[] => [
  { key: `${p}_cnp`, label: 'CNP', w: 3, req: (d) => d[`${p}_cet`] !== 'alta', check: 'cnp', numeric: true, pdf: T(t) },
  { key: `${p}_act`, label: 'Act de identitate', type: 'select', w: 3, req: true, pdf: T(t + 1), groups: [['Cetățeni români', ACTE_RO], ['Cetățeni străini sau apatrizi', ACTE_STRAINI]] },
  { key: `${p}_seria`, label: 'Seria', w: 1, req: (d) => ['CI', 'BI'].includes(d[`${p}_act`]), pdf: T(t + 2) },
  { key: `${p}_nr`, label: 'Număr', w: 2, req: true, pdf: T(t + 3) },
];
const issued = (p: string, t: number): Field[] => [
  { key: `${p}_eliberat`, label: 'Eliberat de', w: 3, req: true, pdf: T(t), hint: 'Ex.: SPCLEP Iași' },
  { key: `${p}_data`, label: 'La data de', type: 'date', w: 3, req: true, pdf: T(t + 1) },
];
const inBucuresti = (k: string): When => (d) => /^bucure/i.test(`${d[`${k}_jud`] ?? ''}`.trim()) || /^bucure/i.test(`${d[`${k}_loc`] ?? ''}`.trim());
const address = (k: string, t: number, [loc, jud] = [t + 6, t + 7]): Field[] => [
  { key: `${k}_str`, label: 'Strada', w: 4, req: true, pdf: T(t), auto: 'address-line1' },
  { key: `${k}_nr`, label: 'Nr.', w: 2, pdf: T(t + 1) },
  { key: `${k}_bl`, label: 'Bloc', w: 2, pdf: T(t + 2) },
  { key: `${k}_sc`, label: 'Scara', w: 2, pdf: T(t + 3) },
  { key: `${k}_ap`, label: 'Apartament', w: 2, pdf: T(t + 4) },
  { key: `${k}_loc`, label: 'Localitatea', w: 3, req: true, pdf: T(loc) },
  { key: `${k}_jud`, label: 'Județ', w: 3, req: true, pdf: T(jud), suggest: JUDETE },
  { key: `${k}_sector`, label: 'Sector', w: 2, req: true, check: 'sector', numeric: true, pdf: T(t + 5), show: inBucuresti(k) },
];
const contact = (p: string, t: number): Field[] => [
  { key: `${p}_mobil`, label: 'Telefon mobil', w: 3, req: p === 'a', check: 'phone', tel: true, pdf: T(t + 1), auto: 'tel' },
  { key: `${p}_mail`, label: 'E-mail', w: 3, check: 'email', pdf: T(t + 3), auto: 'email' },
  { key: `${p}_tel`, label: 'Telefon fix', w: 3, check: 'phone', tel: true, pdf: T(t) },
  { key: `${p}_fax`, label: 'Fax', w: 3, check: 'phone', tel: true, pdf: T(t + 2) },
];
const abroad = (p: string, [nu, da]: [number, number], t: number): Field[] => [
  { key: `${p}_afara`, label: 'Reședința (locul de ședere obișnuită) este în afara României?', type: 'choice', req: true, options: nuDa(nu, da) },
  { key: `${p}_afaraLoc`, label: 'Localitatea', w: 3, req: true, pdf: T(t), show: (d) => d[`${p}_afara`] === 'da' },
  { key: `${p}_afaraTara`, label: 'Țara', w: 3, req: true, pdf: T(t + 1), show: (d) => d[`${p}_afara`] === 'da' },
];
const period = (k: string, from: number, to: number, show = always, req: boolean | When = true): Field[] => [
  { key: `${k}_de`, label: 'De la', type: 'date', w: 3, req, pdf: T(from), show },
  { key: `${k}_pana`, label: 'Până la', type: 'date', w: 3, req, pdf: T(to), show, notBefore: `${k}_de` },
];
const worked = (p: string, [nu, da, ro, ue]: [number, number, number, number], t: number): Field[] => [
  { key: `${p}_lucrat`, label: 'A lucrat 12 luni succesive în ultimele 24 de luni dinaintea nașterii copilului?', type: 'choice', req: true, options: nuDa(nu, da) },
  { key: `${p}_unde`, label: 'Unde a lucrat?', type: 'multi', req: true, show: (d) => d[`${p}_lucrat`] === 'da', options: [opt('ro', 'În România', ro), opt('ue', 'În UE sau SEE, Elveția', ue)] },
  ...only((d) => d[`${p}_lucrat`] === 'da' && (d[`${p}_unde`] ?? []).includes('ro'), [
    { key: `${p}_l1`, type: 'heading', label: 'Perioada lucrată în România' }, ...period(`${p}_ro`, t, t + 1)]),
  ...only((d) => d[`${p}_lucrat`] === 'da' && (d[`${p}_unde`] ?? []).includes('ue'), [
    { key: `${p}_l2`, type: 'heading', label: 'Perioada lucrată în UE, SEE sau Elveția' }, ...period(`${p}_ue`, t + 2, t + 3)]),
];
const assimilated = (p: string, [nu, da]: [number, number], t: number, rows: number): Field[] => [
  { key: `${p}_asim`, label: 'A fost 12 luni succesive din ultimele 24 într-una din perioadele asimilate, înainte de nașterea copilului?', type: 'choice', req: true, options: nuDa(nu, da), hint: 'De exemplu: șomaj, concediu medical, concediu de creștere a copilului, studii la zi.' },
  ...Array.from({ length: rows }, (_, i): Field[] => {
    const k = `${p}_asim${i + 1}`;
    const show = (d: Data) => d[`${p}_asim`] === 'da' && (i === 0 || Boolean(d[`${p}_asim${i}_cod`]));
    const has: boolean | When = i === 0 || ((d: Data) => Boolean(d[`${k}_cod`]));
    return [
      { key: `${k}_cod`, label: i ? `Altă perioadă asimilată (opțional)` : 'Perioada asimilată', type: 'select', req: i === 0, groups: [['Conform anexei', PERIOADE]], pdf: T(t + i * 3), show },
      ...period(k, t + i * 3 + 1, t + i * 3 + 2, show, has),
    ];
  }).flat(),
];

const self: When = (d) => d.calitate === 'indreptatit';
const notSelf: When = (d) => Boolean(d.calitate) && !self(d);
const copyToC: When = (d) => self(d) && Boolean(d.copiazaC);
const other: When = (d) => d.altParinte === 'da';
const cFields = (fields: Field[]) => only(notSelf, mirrorFrom(copyToC, 'a', /^c/, fields));

const child = (i: number): Section => {
  const t = 71 + (i - 1) * 6;
  const c = 49 + (i - 1) * 8;
  const p = `copil${i}`;
  return {
    code: `E${i}`,
    title: `Copilul ${i}`,
    fields: only((d) => i <= Number(d.nrCopii || 1), [
      { key: `${p}_nume`, label: 'Nume', w: 3, req: true, pdf: T(t) },
      { key: `${p}_prenume`, label: 'Prenume', w: 3, req: true, pdf: T(t + 1) },
      { key: `${p}_cnp`, label: 'CNP', w: 3, req: true, check: 'cnp', numeric: true, pdf: T(t + 2) },
      { key: `${p}_act`, label: 'Act de identitate', type: 'select', w: 3, req: true, pdf: T(t + 3), groups: [['Cel mai des', [CERTIFICAT]], ['Cetățeni români', ACTE_RO], ['Cetățeni străini sau apatrizi', ACTE_STRAINI]] },
      { key: `${p}_seria`, label: 'Seria', w: 1, pdf: T(t + 4) },
      { key: `${p}_nr`, label: 'Număr', w: 2, req: true, pdf: T(t + 5) },
      { key: `${p}_calitate`, label: 'Persoana îndreptățită este, pentru acest copil:', type: 'choice', req: true, options: [
        opt('parinte', 'Părinte', c), opt('tutore', 'Tutore', c + 2), opt('adoptiv', 'Părinte adoptiv', c + 4),
        opt('incredintare', 'Persoană care are copilul în încredințare', c + 1), opt('plasament', 'Persoană care are copilul în plasament', c + 3),
        opt('urgenta', 'Persoană care are copilul în plasament în regim de urgență', c + 5)] },
      { key: `${p}_diz`, label: 'Copilul este persoană cu dizabilitate?', type: 'choice', req: true, options: nuDa(c + 6, c + 7) },
    ]),
  };
};

const benefit = (k: string, box: number, t: number, label: string) => ({ k, box, t, label });
const BENEFICII = [
  benefit('mat', 84, 98, 'Indemnizație de maternitate'),
  benefit('cic', 85, 100, 'Indemnizație de creștere a copilului'),
  benefit('stim', 86, 102, 'Stimulent lunar / de inserție'),
  benefit('lun', 87, 104, 'Indemnizație lunară'),
  benefit('spr', 88, 106, 'Sprijin lunar'),
];

const form: Form = {
  id: 'indemnizatie-crestere-copil',
  title: 'Cerere pentru indemnizația de creștere a copilului',
  fileName: (d) => ['cerere-indemnizatie', d.a_nume, d.a_prenume].filter(Boolean).join('-'),
  defaults: () => {
    const now = new Date();
    const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    return { a_cet: 'ro', a_act: 'CI', a_same: true, c_cet: 'ro', c_same: true, z_cet: 'ro', z_same: true, nrCopii: '1',
      copil1_act: 'CN', copil2_act: 'CN', copil3_act: 'CN', copil4_act: 'CN', dataSemnarii: today };
  },
  steps: [
    {
      title: 'Solicitant',
      intro: 'Datele persoanei care depune cererea, așa cum apar în actul de identitate.',
      sections: [
        { code: 'B', title: 'În ce calitate depuneți cererea?', fields: [
          { key: 'calitate', type: 'choice', label: 'Calitatea solicitantului', req: true, options: [
            opt('indreptatit', 'Persoană îndreptățită', 5, 'Cer dreptul pentru mine, de exemplu ca părinte.'),
            opt('reprezentant', 'Reprezentant legal al persoanei îndreptățite', 6),
            opt('mandatar', 'Mandatar al persoanei îndreptățite', 7)] },
        ] },
        { code: 'A1', title: 'Date personale', fields: [...person('a', 1, [1, 2]), { ...country('a', 0), pdf: { page: 0, x: 350, y: 461, w: 164 } }, ...idDoc('a', 3), ...issued('a', 7)] },
        { code: 'A2', title: 'Adresa din actul de identitate', fields: address('a2', 9) },
        { code: 'A3', title: 'Reședința în străinătate', fields: abroad('a', [3, 4], 17) },
        { code: 'A4', title: 'Adresa de reședință sau corespondență', fields: [
          { key: 'a_same', type: 'check', label: 'Aceeași cu adresa din actul de identitate' },
          ...mirrorFrom((d) => d.a_same, 'a2', /^a4/, address('a4', 19, [152, 153]))] },
        { code: 'A5', title: 'Date de contact', fields: contact('a', 25) },
      ],
    },
    {
      title: 'Persoana îndreptățită',
      intro: 'Capitolul C se completează doar când solicitantul nu este chiar persoana îndreptățită.',
      sections: [
        { code: 'C', title: 'Capitolul C', fields: [
          { key: 'cInfo', type: 'note', show: (d) => !d.calitate, label: 'Alegeți mai întâi, la pasul 1, în ce calitate depuneți cererea.' },
          { key: 'cInfo2', type: 'note', show: self, label: 'Ați indicat că sunteți chiar persoana îndreptățită, deci puteți lăsa capitolul necompletat, conform notei din formular.' },
          { key: 'copiazaC', type: 'check', show: self, label: 'Completează totuși capitolul C cu datele mele', hint: 'Bifați dacă instituția vă cere să apară datele și aici.' },
          { key: 'cInfo3', type: 'note', show: notSelf, label: 'Introduceți datele persoanei pe care o reprezentați.' }] },
        { code: 'C1', title: 'Date personale', fields: cFields([...person('c', 29, [8, 9]), country('c', 31), ...idDoc('c', 32), ...issued('c', 36)]) },
        { code: 'C2', title: 'Adresa din actul de identitate', fields: cFields(address('c2', 38)) },
        { code: 'C3', title: 'Reședința în străinătate', fields: cFields(abroad('c', [10, 11], 46)) },
        { code: 'C4', title: 'Adresa de reședință sau corespondență', fields: [
          { key: 'c_same', type: 'check', show: notSelf, label: 'Aceeași cu adresa din actul de identitate' },
          ...address('c4', 48).map((f) => ({ ...f,
            show: f.show ? and(notSelf, f.show) : notSelf,
            // Copy of the applicant's A4, or this person's own C2 when both addresses match.
            mirror: { when: (d: Data) => copyToC(d) || (notSelf(d) && d.c_same), key: (d: Data) => f.key.replace('c4', copyToC(d) ? 'a4' : 'c2') } }))] },
        { code: 'C5', title: 'Date de contact', fields: cFields(contact('c', 56)) },
        { code: 'C6', title: 'Situația școlară', fields: [
          { key: 'studii', type: 'choice', label: 'Studii absolvite', req: true, show: (d) => notSelf(d) || copyToC(d), options: [opt('fara', 'Fără studii', 12), opt('gen', 'Generale', 13), opt('medii', 'Medii', 14), opt('sup', 'Superioare', 15)] }] },
        { code: 'C7', title: 'Dizabilitate', fields: [
          { key: 'c_diz', type: 'choice', label: 'Persoana îndreptățită este persoană cu dizabilitate?', req: true, show: (d) => notSelf(d) || copyToC(d), options: nuDa(16, 17) }] },
      ],
    },
    {
      title: 'Situația profesională',
      intro: 'Situația profesională a solicitantului / persoanei îndreptățite, înainte de nașterea copilului și acum.',
      sections: [
        { code: 'D1', title: 'Ocupația', fields: [
          { key: 'ocupatie', type: 'multi', label: 'Bifați tot ce se potrivește', req: true, options: [
            opt('salariat', 'Salariat', 22), opt('independent', 'Independent', 21), opt('elev', 'Elev', 18), opt('student', 'Student', 19),
            opt('agricol', 'Lucrător agricol', 20), opt('ocazional', 'Lucrător ocazional', 24), opt('somer', 'Șomer', 23), opt('pensionar', 'Pensionar', 25),
            opt('fara', 'Fără loc de muncă', 26), opt('casnic', 'Casnic(ă)', 27), opt('altele', 'Altele', 28)] },
          { key: 'ocupatieAlta', label: 'Precizați ocupația', req: true, pdf: T(60), show: (d) => (d.ocupatie ?? []).includes('altele') }] },
        { code: 'D2', title: 'Munca în străinătate', fields: [
          { key: 'd_afara', type: 'choice', label: 'Lucrează în afara României?', req: true, options: nuDa(29, 30) }] },
        { code: 'D3', title: 'Perioada lucrată', fields: worked('d', [31, 32, 33, 34], 61) },
        { code: 'D4', title: 'Veniturile din cele 12 luni', fields: [
          { key: 'venituri', type: 'multi', label: 'În cele 12 luni lucrate a realizat venituri din:', req: true, show: (d) => d.d_lucrat === 'da', options: [
            opt('sal', 'Salarii și asimilate salariilor', 35), opt('ind', 'Activități independente', 36),
            opt('agr', 'Activități agricole, silvicultură și piscicultură', 37), opt('asim', 'Venituri realizate în perioadele asimilate', 38)] }] },
        { code: 'D5', title: 'Perioade asimilate', fields: assimilated('d', [39, 40], 65, 2) },
      ],
    },
    {
      title: 'Drepturi și copii',
      intro: 'Ce solicitați și pentru care copii.',
      sections: [
        { code: 'D', title: 'Drepturile solicitate', fields: [
          { key: 'drepturi', type: 'multi', label: 'Vă rog să aprobați acordarea următoarelor drepturi', req: true, options: [
            opt('2ani', 'Indemnizație de creștere a copilului până la 2 ani', 41),
            opt('3ani', 'Indemnizație de creștere a copilului până la 3 ani (copil cu dizabilitate)', 42),
            opt('stim', 'Stimulent de inserție', 43),
            opt('i37', 'Indemnizație lunară pentru îngrijirea copilului între 3 și 7 ani (copil cu dizabilitate)', 44),
            opt('redus', 'Indemnizație lunară pentru program de lucru redus', 45),
            opt('s03', 'Sprijin lunar pentru îngrijire copil 0 – 3(2) ani', 46),
            opt('s37', 'Sprijin lunar pentru îngrijire copil 3(2) – 7 ani', 47),
            opt('aloc', 'Alocația de stat pentru copii', 48, 'Se poate cere în același formular.')] }] },
        { code: 'E', title: 'Copiii', fields: [
          { key: 'nrCopii', type: 'choice', label: 'Pentru câți copii depuneți cererea?', req: true, options: ['1', '2', '3', '4'].map((n) => opt(n, n)) }] },
        child(1), child(2), child(3), child(4),
      ],
    },
    {
      title: 'Plată și beneficii',
      intro: 'Cum doriți să primiți banii și ce beneficii a mai primit persoana îndreptățită.',
      sections: [
        { code: 'F', title: 'Modalitatea de plată', fields: [
          { key: 'plata', type: 'choice', label: 'Doresc plata prin', req: true, options: [opt('cont', 'Cont bancar', 82), opt('posta', 'Mandat poștal', 81), opt('altele', 'Altă modalitate', 83)] },
          ...only((d) => d.plata === 'cont', [
            { key: 'titular', label: 'Numele titularului de cont', w: 3, req: true, pdf: T(95) },
            { key: 'banca', label: 'Banca', w: 3, req: true, pdf: T(97) },
            { key: 'iban', label: 'IBAN', req: true, check: 'iban', pdf: T(96), hint: '24 de caractere, începe cu RO' }]),
          // The template has no input for this dotted line, so its position is given directly.
          { key: 'plataAlta', label: 'Precizați modalitatea', req: true, show: (d) => d.plata === 'altele', pdf: { page: 3, x: 94, y: 719, w: 392 } }] },
        { code: 'G', title: 'Beneficii primite anterior', fields: [
          { key: 'g', type: 'choice', label: 'Persoana îndreptățită a mai beneficiat de indemnizații, stimulent sau sprijin lunar?', req: true, options: [opt('nu', 'Nu', 89), opt('da', 'Da')] },
          { key: 'gTip', type: 'multi', label: 'De care dintre ele?', req: true, show: (d) => d.g === 'da', options: BENEFICII.map((b) => opt(b.k, b.label, b.box)) },
          ...BENEFICII.flatMap((b) => only((d) => d.g === 'da' && (d.gTip ?? []).includes(b.k), [
            { key: `g_${b.k}_t`, type: 'heading', label: b.label }, ...period(`g_${b.k}`, b.t, b.t + 1)]))] },
        { code: 'H', title: 'Asistent personal', fields: [
          { key: 'asistent', type: 'choice', label: 'Persoana îndreptățită este asistent personal?', req: true, options: nuDa(91, 90) },
          { key: 'art42', type: 'choice', label: 'Beneficiază de indemnizația prevăzută la art. 42 din Legea nr. 448/2006?', req: true, options: nuDa(93, 92) }] },
      ],
    },
    {
      title: 'Celălalt părinte',
      intro: 'Declarația celuilalt părinte (soț/soție al/a persoanei îndreptățite), pagina 5 din formular.',
      sections: [
        { code: '', title: 'Declarația', fields: [
          { key: 'altParinte', type: 'choice', label: 'Completați declarația celuilalt părinte?', req: true, options: [opt('da', 'Da'), opt('nu', 'Nu, las pagina necompletată')] }] },
        { code: 'A1', title: 'Date personale', fields: only(other, [...person('z', 109, [94, 95]), country('z', 111), ...idDoc('z', 112), ...issued('z', 116)]) },
        { code: 'A2', title: 'Adresa din actul de identitate', fields: [
          { key: 'z_caSolicitant', type: 'check', show: other, label: 'Aceeași cu adresa din actul de identitate al solicitantului' },
          ...only(other, mirrorFrom((d) => other(d) && d.z_caSolicitant, 'a2', /^z2/, address('z2', 118)))] },
        { code: 'A3', title: 'Adresa de reședință sau corespondență', fields: [
          { key: 'z_same', type: 'check', show: other, label: 'Aceeași cu adresa din actul de identitate' },
          ...only(other, mirrorFrom((d) => other(d) && d.z_same, 'z2', /^z3/, address('z3', 126)))] },
        { code: 'A4', title: 'Date de contact', fields: only(other, contact('z', 134)) },
        { code: 'B–C', title: 'Reședința și munca', fields: only(other, [
          { key: 'z_afara', type: 'choice', label: 'Are reședința (locul de ședere obișnuită) în afara României?', req: true, options: nuDa(96, 97) },
          { key: 'z_lucreazaAfara', type: 'choice', label: 'Lucrează în afara României?', req: true, options: nuDa(98, 99) }]) },
        { code: 'D', title: 'Perioada lucrată', fields: only(other, worked('z', [100, 101, 102, 103], 138)) },
        { code: 'E', title: 'Perioade asimilate', fields: only(other, assimilated('z', [104, 105], 142, 3)) },
        { code: 'F', title: 'Alte beneficii', fields: only(other, [
          { key: 'z_benef', type: 'choice', label: 'Beneficiază de indemnizație pentru creșterea copilului sau de stimulent (lunar / de inserție)?', req: true, options: nuDa(106, 107) }]) },
      ],
    },
    {
      title: 'Descarcă PDF',
      final: true,
      intro: 'Verificați ce lipsește, apoi descărcați cererea, tipăriți-o și semnați-o.',
      sections: [
        { code: '', title: 'Data de pe cerere', fields: [
          { key: 'dataSemnarii', type: 'date', long: true, label: 'Data semnării', w: 3, req: true, pdf: T(108) },
          { key: 'z_dataSemnarii', type: 'date', long: true, label: 'Data semnării', pdf: T(151), mirror: { when: other, key: 'dataSemnarii' }, show: () => false }] },
      ],
    },
  ],
  /** Attachments that the form itself asks for, given the answers. */
  attachments: (d) => {
    const list = [];
    const jobs = (d.ocupatie ?? []).filter((o: string) => ['elev', 'student', 'salariat', 'somer', 'pensionar'].includes(o));
    if (jobs.length) list.push('Adeverință privind situația profesională, de la unitatea școlară, angajator sau organele competente (D1)');
    if (d.d_lucrat === 'da') list.push('Adeverință de la angajator pentru cele 12 luni lucrate, cu CUI-ul pentru România (D3)');
    if ((notSelf(d) || copyToC(d)) && d.c_diz === 'da') list.push('Acte doveditoare pentru dizabilitatea persoanei îndreptățite: mandat poștal, extras de cont, decizie sau adeverință (C7)');
    for (let i = 1; i <= Number(d.nrCopii || 1); i++) {
      if (d[`copil${i}_diz`] === 'da') list.push(`Copie după certificatul de încadrare în grad de handicap, copilul ${i} (E${i})`);
    }
    return list;
  },
};

export default form;

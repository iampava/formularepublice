// The declaration for the tax on homes owned by natural persons: national model 2016 ITL-001, which every office prints with its own
// header and layout. The questions are the same for all of them; each folder has its own template.pdf, layout.json and form.ts,
// and passes in what is specific to that office. All layouts use the same place names.
//
// Homes only. Left blank, and therefore not in the layouts: sections V-VII (non-residential and mixed use), the block for people
// who can't read or write, the tax number and agricultural register, and what the tax office fills in (zone, rank, officer).
// The paper has room for three owners; with more, it asks for a second declaration.

import { COUNTIES, ROMANIAN_IDS, always, has, only, opt } from '@formulare/engine/kit';
import type { Data, Field, Form, Option, Step, When } from '@formulare/engine/types';

/** A paper to attach: how we ask for it, how it is written on the declaration, and when it applies. */
interface Paper { value: string; label: string; onPaper: string; hint?: string; show?: When }

export interface Office {
  /** The office that takes the declaration, as in "Depuneți-o la ...". */
  name: string;
  /** Where the home has to be, as in "Doar pentru locuințe din ...". */
  area: string;
  city: string;
  /** What goes under "Județul/Sectorul" for the home. */
  county: string;
  papers: Paper[];
  /** Lines for attached papers. */
  paperLines: number;
  /** The paper has a box for residential buildings in its title. */
  hasResidentialBox: boolean;
  /** The paper ends with a request to be answered by e-mail. */
  hasEmailReply?: boolean;
  /** Where to sign, as in "Tipăriți declarația și semnați-o ...". */
  signAt: string;
  after?: string[];
}

export const isBuilt: When = (d) => d.origin === 'built';
export const isHouse: When = (d) => d.kind === 'house';
export const isRepresented: When = (d) => Boolean(d.represented);
export const isExempt: When = (d) => d.exempt === 'yes';
export const livesAbroad: When = (d) => d.owner1_lives === 'abroad';
export const not = (when: When): When => (d) => !when(d);
const isFlat: When = (d) => d.kind === 'flat';

const yesNo = [opt('yes', 'Da'), opt('no', 'Nu')];
const none = (label: string): Option => ({ ...opt('none', label), exclusive: true });

/** An answer that is only written on paper, never asked. */
const written = (place: string, get: (data: Data) => string | undefined): Field =>
  ({ key: `paper_${place}`, label: place, pdf: place, derive: { when: always, get } });
const ticked = (place: string, when: When): Field =>
  ({ key: `paper_${place}`, label: place, type: 'choice', options: [opt('yes', 'Da', place)], derive: { when: always, get: (d) => (when(d) ? 'yes' : undefined) } });
/** A pair of Yes/No boxes; `undefined` ticks neither. */
const tickedPair = (place: string, get: (data: Data) => boolean | undefined): Field => ({
  key: `paper_${place}`, label: place, type: 'choice', options: [opt('yes', 'Da', `${place}_yes`), opt('no', 'Nu', `${place}_no`)],
  derive: { when: always, get: (d) => ({ true: 'yes', false: 'no' })[String(get(d))] },
});

const formatDate = (iso = '') => (/^\d{4}-\d\d-\d\d$/.test(iso) ? iso.split('-').reverse().join('.') : undefined);
const today = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};

// ---- Addresses. The questions and the places on paper are separate, because an address is often one we already know.

const INSIDE = ['street', 'number', 'building', 'entrance', 'floor', 'apartment'] as const;
type Address = Partial<Record<(typeof INSIDE)[number] | 'postcode' | 'city' | 'county', string>>;

const isBucharest = (who: string): When => (d) => /^bucure[sșş]ti$/i.test(String(d[`${who}_county`] ?? '').trim());

/** Street to apartment, and the postcode. `applies`: when it is asked at all. */
const streetFields = (who: string, applies: When, self: boolean): Field[] => only(applies, [
  { key: `${who}_street`, label: 'Strada', w: 4, auto: self ? 'address-line1' : undefined, hint: 'Lăsați gol dacă localitatea nu are străzi.' },
  { key: `${who}_number`, label: 'Nr.', w: 2, req: true },
  { key: `${who}_building`, label: 'Bloc', w: 3 },
  { key: `${who}_entrance`, label: 'Scara', w: 3 },
  { key: `${who}_floor`, label: 'Etaj', w: 3 },
  { key: `${who}_apartment`, label: 'Apart.', w: 3 },
]);
const postcode = (who: string, applies: When, self: boolean): Field =>
  ({ key: `${who}_postcode`, label: 'Cod poștal', w: 3, numeric: true, show: applies, auto: self ? 'postal-code' : undefined });
const addressFields = (who: string, applies: When, self = false): Field[] => [
  ...only(applies, [
    { key: `${who}_county`, label: 'Județul', w: 3, req: true, suggest: COUNTIES },
    { key: `${who}_city`, label: 'Localitatea', w: 3, req: true, show: not(isBucharest(who)) },
    { key: `${who}_sector`, label: 'Sectorul', w: 3, req: true, check: 'sector', numeric: true, show: isBucharest(who) },
  ]),
  ...streetFields(who, applies, self),
  postcode(who, applies, self),
];

const typedStreet = (d: Data, who: string): Address => Object.fromEntries([...INSIDE, 'postcode'].map((part) => [part, d[`${who}_${part}`]]));
const typedAddress = (d: Data, who: string): Address => ({
  ...typedStreet(d, who),
  ...(isBucharest(who)(d) ? { city: 'București', county: d[`${who}_sector`] ? `Sector ${d[`${who}_sector`]}` : undefined } : { city: d[`${who}_city`], county: d[`${who}_county`] }),
});

/** Writes an address in its places on paper. */
const addressPlaces = (prefix: string, parts: (keyof Address)[], get: (data: Data) => Address): Field[] =>
  parts.map((part) => written(`${prefix}_${part}`, (d) => get(d)[part]));

// ---- The home, and the table with a column for each kind of building

const WALLS = [
  opt('fired', 'Beton armat sau cărămidă arsă', undefined, 'Sau alt material obținut prin tratament termic sau chimic, de exemplu BCA'),
  opt('raw', 'Lemn, piatră naturală, cărămidă nearsă sau vălătuci', undefined, 'Sau alt material netratat termic sau chimic, de exemplu chirpici'),
];
const INSTALLATIONS = ['water', 'sewage', 'electricity', 'heating'];
const ROOMS: [value: string, label: string, hint: string, title: string][] = [
  ['annex', 'O anexă', 'Clădire separată de locuință: garaj, magazie, bucătărie de vară', 'Anexa'],
  ['living', 'Camere în care se locuiește, la subsol, demisol sau mansardă', '', 'Camerele de la subsol, demisol sau mansardă'],
  ['storage', 'Alte încăperi la subsol, demisol sau mansardă', 'Folosite pentru altceva decât locuit: boxă, pivniță', 'Celelalte încăperi de la subsol, demisol sau mansardă'],
];
const hasRoom = (room: string): When => (d) => has(d, 'extras', room);

const areaFields = (what: string, applies: When): Field[] => only(applies, [
  { key: `${what}_built`, label: 'Suprafața construită desfășurată (m²)', w: 3, check: 'number', numeric: true, req: (d) => !d[`${what}_usable`], hint: 'Toate nivelurile, cu tot cu pereți' },
  { key: `${what}_usable`, label: 'Suprafața utilă (m²)', w: 3, check: 'number', numeric: true, req: (d) => !d[`${what}_built`], hint: 'Fără pereți' },
]);

/** Which of the user's buildings goes in a column of the table. */
const COLUMNS: Record<string, { what: string; applies: When }> = {
  a: { what: 'home', applies: (d) => d.home_walls === 'fired' },
  b: { what: 'home', applies: (d) => d.home_walls === 'raw' },
  c: { what: 'annex', applies: (d) => hasRoom('annex')(d) && d.annex_walls === 'fired' },
  d: { what: 'annex', applies: (d) => hasRoom('annex')(d) && d.annex_walls === 'raw' },
  e: { what: 'living', applies: hasRoom('living') },
  f: { what: 'storage', applies: hasRoom('storage') },
};
/** The paper only has "yes" for all four installations together. */
const hasAllInstallations = (d: Data, what: string): boolean | undefined => {
  if (what === 'home') return d.installations?.length ? INSTALLATIONS.every((i) => has(d, 'installations', i)) : undefined;
  return d[`${what}_installations`] ? d[`${what}_installations`] === 'yes' : undefined;
};
const table = Object.entries(COLUMNS).flatMap(([column, { what, applies }]) => [
  tickedPair(`${column}_installations`, (d) => (applies(d) ? hasAllInstallations(d, what) : undefined)),
  written(`${column}_usable`, (d) => (applies(d) ? d[`${what}_usable`] : undefined)),
  written(`${column}_built`, (d) => (applies(d) ? d[`${what}_built`] : undefined)),
]);

export function buildingTaxForm(office: Office): Form {
  const homeAddress = (d: Data): Address => {
    const { street, number, ...flat } = typedStreet(d, 'home');
    return { street, number, ...(isFlat(d) ? flat : {}), postcode: undefined, city: office.city, county: office.county };
  };

  // ---- Owners

  const hasOwner = (n: number): When => (d) => n === 1 || Number(d.coowners ?? 0) >= n - 1;
  const ownAddress = (d: Data, who: string): Address => {
    if (d[`${who}_lives`] === 'home') return { ...homeAddress(d), postcode: d[`${who}_postcode`] };
    if (d[`${who}_lives`] === 'owner1') return ownAddress(d, 'owner1');
    return d[`${who}_lives`] === 'other' ? typedAddress(d, who) : {};
  };
  const mailAddress = (d: Data, who: string): Address => {
    const choice = d[`${who}_mail`];
    if (choice === 'own') return ownAddress(d, who);
    if (choice === 'home') return homeAddress(d);
    if (choice === 'owner1') return mailAddress(d, 'owner1');
    return choice === 'other' ? { ...typedStreet(d, `${who}_mail`), city: d[`${who}_mail_city`] } : {};
  };
  /** The mail address has no place for the county, so the sector goes next to the city. */
  const mailLine = (d: Data, who: string): Address => {
    const address = mailAddress(d, who);
    return /^sector/i.test(address.county ?? '') ? { ...address, city: `${address.city}, ${address.county}` } : address;
  };

  const ownerPlaces = (n: number): Field[] => {
    const who = `owner${n}`;
    const applies = hasOwner(n);
    const asked = (get: (d: Data) => Address) => (d: Data) => (applies(d) ? get(d) : {});
    return [
      ...addressPlaces(who, [...INSIDE, 'postcode', 'city', 'county'], asked((d) => ownAddress(d, who))),
      written(`${who}_country`, (d) => (applies(d) && ownAddress(d, who).city ? 'România' : undefined)),
      ...addressPlaces(`${who}_mail`, [...INSIDE, 'postcode', 'city'], asked((d) => mailLine(d, who))),
      ticked(`${who}_has_cnp`, (d) => applies(d) && !d[`${who}_noCnp`] && Boolean(d[`${who}_cnp`])),
    ];
  };
  const identity = (who: string, self: boolean): Field[] => [
    { key: `${who}_lastName`, label: 'Numele', w: 3, req: true, pdf: `${who}_last_name`, auto: self ? 'family-name' : undefined },
    { key: `${who}_firstName`, label: 'Prenumele', w: 3, req: true, pdf: `${who}_first_name`, auto: self ? 'given-name' : undefined },
    { key: `${who}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: `${who}_cnp`, show: (d) => !d[`${who}_noCnp`] },
    { key: `${who}_noCnp`, type: 'check', label: self ? 'Nu am CNP' : 'Nu are CNP', hint: 'Veți scrie codul fiscal de mână, pe declarația tipărită.' },
  ];
  const contact = (n: number): Field[] => {
    const who = `owner${n}`;
    const self = n === 1;
    const elsewhere: When = (d) => d[`${who}_mail`] === 'other';
    return [
      { key: `${who}_mail`, type: 'choice', label: self ? 'Unde vreți să primiți scrisorile?' : 'Unde vrea să primească scrisorile?', req: true, options: [
        { ...opt('own', 'La adresa din buletin'), show: (d) => d[`${who}_lives`] !== 'abroad' },
        ...(self ? [{ ...opt('home', 'La locuința declarată'), show: (d: Data) => d.owner1_lives !== 'home' }] : [opt('owner1', 'La aceeași adresă ca dvs.')]),
        opt('other', 'La altă adresă'),
      ] },
      { key: `${who}_mail_city`, label: 'Localitatea', req: true, show: elsewhere, hint: 'Ex.: București, sector 3' },
      ...streetFields(`${who}_mail`, elsewhere, false),
      postcode(`${who}_mail`, elsewhere, false),
      { key: `${who}_emailOnly`, type: 'choice', label: self ? 'Sunteți de acord să primiți actele fiscale doar pe e-mail?' : 'Este de acord să primească actele fiscale doar pe e-mail?', req: true,
        hint: 'Pe formular: „actele administrative fiscale să-mi fie comunicate exclusiv la adresa de poștă electronică”.',
        options: [opt('yes', 'Da', `${who}_email_only_yes`), opt('no', 'Nu', `${who}_email_only_no`)] },
      ...(self && office.hasEmailReply ? [{
        key: 'emailReply', type: 'choice', label: 'Vreți răspunsul la această declarație pe e-mail?', req: true,
        hint: 'Dacă alegeți „Da”, declarați și că: anunțați primăria dacă se schimbă adresa de e-mail; sunteți de acord să vă trimită acolo informații, date personale, clarificări și completări; știți că nu răspunde dacă adresa este greșită sau serverul de e-mail nu merge.',
        options: [opt('yes', 'Da', 'email_reply'), opt('no', 'Nu')],
      } satisfies Field] : []),
      { key: `${who}_email`, label: 'E-mail', w: 3, check: 'email', pdf: `${who}_email`, auto: self ? 'email' : undefined, req: (d) => d[`${who}_emailOnly`] === 'yes' || (self && d.emailReply === 'yes') },
      { key: `${who}_phone`, label: 'Telefon', w: 3, check: 'phone', tel: true, pdf: `${who}_phone`, auto: self ? 'tel' : undefined },
    ];
  };
  const share = (who: string, label: string): Field => ({ key: `${who}_share`, label, w: 3, hint: 'Ex.: 1/2. Lăsați gol dacă actul nu spune.' });
  const coownerSteps = (n: number): Step[] => {
    const who = `owner${n}`;
    const applies = hasOwner(n);
    const group = n === 2 ? 'Celălalt proprietar' : 'Al treilea proprietar';
    return [
      {
        group, title: n === 2 ? 'Cine este celălalt proprietar?' : 'Cine este al treilea proprietar?', show: applies,
        sections: [
          { fields: only(applies, [...identity(who, false), share(who, 'Ce parte din locuință are?')]) },
          { fields: only(applies, [{ key: `${who}_lives`, type: 'choice', label: 'Ce adresă are în buletin?', req: true, options: [
            opt('owner1', 'Aceeași ca dvs.'), { ...opt('home', 'Locuința declarată'), show: (d) => d.owner1_lives !== 'home' }, opt('other', 'Altă adresă'),
          ] }]) },
          { fields: addressFields(who, (d) => applies(d) && d[`${who}_lives`] === 'other') },
        ],
      },
      { group, title: n === 2 ? 'Cum poate fi contactat celălalt proprietar?' : 'Cum poate fi contactat al treilea proprietar?', show: applies, sections: [{ fields: only(applies, contact(n)) }] },
    ];
  };

  // ---- The identity document of whoever signs

  const identityDocument = (who: string, applies: When): Field[] => only(applies, [
    { key: `${who}_idType`, label: 'Ce act este?', type: 'select', req: true, options: ROMANIAN_IDS },
    { key: `${who}_idSeries`, label: 'Seria', w: 3, hint: 'Ex.: RK. Lăsați gol dacă nu are.' },
    { key: `${who}_idNumber`, label: 'Numărul', w: 3, req: true, hint: 'Ex.: 123456' },
    { key: `${who}_idIssuer`, label: 'Eliberat de', w: 3, req: true, hint: 'Instituția scrisă pe act. Ex.: SPCLEP' },
    { key: `${who}_idDate`, label: 'La data de', type: 'date', w: 3, req: true, hint: 'Începutul valabilității' },
  ]);
  const signer = (d: Data) => (isRepresented(d) ? 'representative' : 'owner1');

  // ---- Attached papers

  const applicable = (d: Data) => office.papers.filter((p) => !p.show || p.show(d));
  const paperLine = (line: number): Field => written(`paper${line}`, (d) => applicable(d)
    .filter((p) => has(d, 'papers', p.value)).filter((_, i) => i % office.paperLines === line - 1).map((p) => p.onPaper).join(', ') || undefined);

  return {
    prepare: [
      'Buletinul',
      'Actul locuinței: contractul, certificatul de moștenitor sau procesul-verbal de recepție',
      'Schița (releveul) sau alt act în care scrie suprafața',
      'Dacă aveți locuința împreună cu altcineva: și buletinul acelei persoane',
    ],
    fileName: (d) => `impozit-locuinta-${d.owner1_lastName || 'declaratie'}`,
    defaults: () => ({ owner1_idType: 'CI', representative_idType: 'CI' }),
    steps: [
      {
        group: 'Locuința', title: 'Unde este locuința?',
        intro: `Doar pentru locuințe din ${office.area}. Dacă în clădire este și o firmă, fie și numai cu sediul, sau dacă o folosiți pentru altceva decât locuit, acest formular nu vi se potrivește: cereți declarația pe hârtie la ${office.name}.`,
        sections: [{ fields: [
          { key: 'kind', type: 'choice', label: 'Ce declarați?', req: true, options: [opt('flat', 'Un apartament'), opt('house', 'O casă')] },
          { key: 'home_street', label: 'Strada', w: 4, req: true, pdf: 'home_street' },
          { key: 'home_number', label: 'Nr.', w: 2, req: true, pdf: 'home_number' },
          ...only(isFlat, [
            { key: 'home_building', label: 'Bloc', w: 3, pdf: 'home_building' },
            { key: 'home_entrance', label: 'Scara', w: 3, pdf: 'home_entrance' },
            { key: 'home_floor', label: 'Etaj', w: 3, pdf: 'home_floor', hint: 'Ex.: 3, sau P pentru parter' },
            { key: 'home_apartment', label: 'Apart.', w: 3, req: true, pdf: 'home_apartment' },
          ]),
          ...(office.hasResidentialBox ? [ticked('residential', (d) => Boolean(d.kind))] : []),
        ] }],
      },
      {
        group: 'Locuința', title: 'Cum ați obținut-o?',
        sections: [{ fields: [
          { key: 'origin', type: 'choice', label: 'Cum a devenit a dvs.?', req: true, options: [
            opt('bought', 'Am cumpărat-o', undefined, 'Luați datele din contractul de vânzare-cumpărare'),
            opt('built', 'Am construit-o', undefined, 'Luați datele din procesul-verbal de recepție'),
            opt('received', 'Am moștenit-o sau am primit-o', undefined, 'Luați datele din certificatul de moștenitor, actul de donație sau hotărârea judecătorească'),
          ] },
          { key: 'deedNumber', label: 'Numărul actului', w: 3, req: true, pdf: 'deed_number' },
          { key: 'deedDate', label: 'Data actului', type: 'date', long: true, w: 3, req: true, pdf: 'deed_date' },
          { key: 'deedValue', label: 'Valoarea din act (lei)', check: 'amount', numeric: true, pdf: 'deed_value', hint: 'Lăsați gol dacă actul nu spune o valoare în lei.' },
        ] }],
      },
      {
        group: 'Locuința', title: 'Cum este construită?',
        sections: [{ fields: [
          { key: 'home_walls', type: 'choice', label: 'Din ce sunt pereții exteriori?', req: true, options: WALLS },
          { key: 'installations', type: 'multi', label: 'Ce instalații are?', req: true, hint: 'Alegeți tot ce are.', options: [
            opt('water', 'Apă'), opt('sewage', 'Canalizare'), opt('electricity', 'Electricitate'), opt('heating', 'Încălzire'), none('Nimic din listă'),
          ] },
          { key: 'home_year', label: 'Anul construirii', w: 3, req: true, check: 'number', numeric: true, pdf: 'home_year', hint: 'Îl găsiți de obicei în certificatul energetic.' },
          { key: 'bigBlock', type: 'choice', label: 'Este într-un bloc cu mai mult de 3 etaje și 8 apartamente?', req: true, show: isFlat,
            options: [opt('yes', 'Da', 'big_block_yes'), opt('no', 'Nu', 'big_block_no')], derive: { when: isHouse, get: () => 'no' } },
        ] }],
      },
      {
        group: 'Locuința', title: 'Ce suprafață are?', intro: 'Scrieți ce găsiți în acte. Una dintre cele două suprafețe este de ajuns.',
        sections: [
          { fields: areaFields('home', always) },
          { fields: [{ key: 'extras', type: 'multi', label: 'Mai aveți ceva la aceeași adresă?', req: true, hint: 'Pe declarație, acestea se scriu separat de locuință.', options: [
            none('Nu, nimic altceva'), ...ROOMS.map(([value, label, hint]) => opt(value, label, undefined, hint || undefined)),
          ] }] },
          ...ROOMS.map(([room, , , title]) => ({ title, fields: [
            ...(room === 'annex' ? only(hasRoom(room), [{ key: 'annex_walls', type: 'choice', label: 'Din ce sunt pereții exteriori?', req: true, options: WALLS }]) : []),
            ...only(hasRoom(room), [{ key: `${room}_installations`, type: 'choice', label: 'Are toate patru: apă, canalizare, electricitate și încălzire?', req: true, options: yesNo }]),
            ...areaFields(room, hasRoom(room)),
          ] })),
          { fields: table },
        ],
      },
      {
        group: 'Datele dvs.', title: 'Cine sunteți?',
        sections: [
          { fields: [
            ...identity('owner1', true),
            { key: 'coowners', type: 'choice', label: 'Mai are cineva locuința împreună cu dvs.?', req: true, hint: 'De exemplu soțul sau soția. Dacă sunteți mai mult de trei proprietari, este nevoie de încă o declarație pentru ceilalți.',
              options: [opt('0', 'Nu'), opt('1', 'Încă o persoană'), opt('2', 'Încă două')] },
            { ...share('owner1', 'Ce parte din locuință aveți dvs.?'), show: hasOwner(2) },
          ] },
          { fields: [{ key: 'represented', type: 'check', label: 'Completez pentru altcineva, ca împuternicit', hint: 'Scrieți peste tot datele proprietarului. Pe ale dvs. le cerem separat, mai târziu.' }] },
          { fields: [
            ...[1, 2, 3].flatMap(ownerPlaces),
            written('owner1_share', (d) => (d.coowners === '0' ? '100%' : hasOwner(2)(d) ? d.owner1_share : undefined)),
            ...[2, 3].map((n) => written(`owner${n}_share`, (d) => (hasOwner(n)(d) ? d[`owner${n}_share`] : undefined))),
          ] },
        ],
      },
      {
        group: 'Datele dvs.', title: 'Ce adresă aveți în buletin?',
        sections: [{ fields: [
          { key: 'owner1_lives', type: 'choice', label: 'Adresa din buletin', req: true, options: [opt('home', 'Este chiar locuința declarată'), opt('other', 'Este altă adresă din România'), opt('abroad', 'Locuiesc în altă țară')] },
          ...addressFields('owner1', (d) => d.owner1_lives === 'other', true).filter((f) => f.key !== 'owner1_postcode'),
          postcode('owner1', (d) => d.owner1_lives === 'home' || d.owner1_lives === 'other', true),
          { key: 'foreignAddress', label: 'Adresa completă, cu țara', req: true, show: livesAbroad, pdf: 'foreign_address' },
        ] }],
      },
      { group: 'Datele dvs.', title: 'Cum vă poate contacta primăria?', sections: [{ fields: [
        ...contact(1),
        ...(office.hasEmailReply ? [
          ...['email_changes', 'email_consent', 'email_liability'].map((place) => ticked(place, (d) => d.emailReply === 'yes')),
          { ...written('email_reply_address', (d) => (d.emailReply === 'yes' ? d.owner1_email : undefined)), check: 'email' as const },
        ] : []),
      ] }] },
      { group: 'Datele dvs.', title: 'Ce scrie pe actul dvs. de identitate?', show: not(isRepresented), sections: [{ fields: identityDocument('owner1', not(isRepresented)) }] },
      ...coownerSteps(2),
      ...coownerSteps(3),
      {
        group: 'Împuternicitul', title: 'Cine este împuternicitul?', intro: 'Datele persoanei care semnează și depune declarația.', show: isRepresented,
        sections: [
          { fields: only(isRepresented, [
            { key: 'representative_lastName', label: 'Numele', w: 3, req: true, pdf: 'representative_last_name' },
            { key: 'representative_firstName', label: 'Prenumele', w: 3, req: true, pdf: 'representative_first_name' },
            { key: 'representative_cnp', label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: 'representative_cnp' },
            { key: 'representative_phone', label: 'Telefon', w: 3, check: 'phone', tel: true, pdf: 'representative_phone' },
            { key: 'representative_email', label: 'E-mail', w: 3, check: 'email', pdf: 'representative_email' },
          ]) },
          { title: 'Actul de identitate', fields: identityDocument('representative', isRepresented) },
          { fields: [
            written('id_type', (d) => (d[`${signer(d)}_idNumber`] ? d[`${signer(d)}_idType`] : undefined)),
            written('id_series', (d) => d[`${signer(d)}_idSeries`]),
            written('id_number', (d) => d[`${signer(d)}_idNumber`]),
            written('id_issuer', (d) => d[`${signer(d)}_idIssuer`]),
            written('id_date', (d) => formatDate(d[`${signer(d)}_idDate`])),
          ] },
        ],
      },
      {
        group: 'Împuternicitul', title: 'Ce adresă are împuternicitul?', show: isRepresented,
        sections: [{ fields: [
          ...addressFields('representative', isRepresented),
          ...addressPlaces('representative', [...INSIDE, 'postcode', 'city', 'county'], (d) => (isRepresented(d) ? typedAddress(d, 'representative') : {})),
          written('representative_country', (d) => (isRepresented(d) && typedAddress(d, 'representative').city ? 'România' : undefined)),
        ] }],
      },
      {
        group: 'Ultimele întrebări', title: 'Mai avem două întrebări',
        sections: [{ fields: [
          { key: 'exempt', type: 'choice', label: 'Aveți dreptul la scutire sau reducere de impozit pentru locuință?', req: true, options: [opt('no', 'Nu', 'exempt_no'), opt('yes', 'Da', 'exempt_yes')] },
          { key: 'exemptionShare', label: 'Cât este scutirea sau reducerea?', w: 3, show: isExempt, pdf: 'exemption_share', hint: 'Ex.: 100%' },
          { key: 'exemptionCapacity', label: 'În ce calitate o primiți?', w: 3, req: true, show: isExempt, pdf: 'exemption_capacity', hint: 'Ex.: persoană cu handicap grav' },
          { key: 'papers', type: 'multi', label: 'Ce acte atașați?', hint: 'Le trecem pe declarație.', req: true, options: office.papers.map((p) => ({ value: p.value, label: p.label, hint: p.hint, show: p.show })) },
          ...Array.from({ length: office.paperLines }, (_, i) => paperLine(i + 1)),
        ] }],
      },
      {
        group: 'Gata', title: 'Descărcați declarația', final: true,
        sections: [{ title: 'Ultimul detaliu', fields: [
          { key: 'signingToday', type: 'quick', label: 'Semnez astăzi', set: () => ({ signingDate: today() }) },
          { key: 'signingDate', label: 'Data semnării', type: 'date', long: true, req: true, pdf: 'signing_date' },
        ] }],
      },
    ],
    after: (d) => [
      `Tipăriți declarația și semnați-o ${office.signAt}, la „Semnătura ${isRepresented(d) ? 'împuternicitului' : 'contribuabilului'}”.`,
      ...([1, 2, 3].some((n) => hasOwner(n)(d) && d[`owner${n}_noCnp`]) ? ['Pentru proprietarul fără CNP: bifați de mână ce fel de cod fiscal are și scrieți-l în căsuțele de pe prima pagină.'] : []),
      'Certificați copiile atașate: scrieți pe ele „Conform cu originalul” și semnați.',
      `Depuneți-o la ${office.name}, împreună cu actele de mai jos.`,
      ...(office.after ?? []),
      'Lăsați goale numărul de rol, registrul agricol, secțiunile V–VII și ultimul tabel, care este pentru organul fiscal.',
    ],
    attachments: (d) => applicable(d).map((p) => (p.hint ? `${p.label}. ${p.hint}` : p.label)),
  };
}

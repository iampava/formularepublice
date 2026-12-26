// The declaration for the tax on homes owned by natural persons: national model 2016 ITL-001, which every office prints with its own
// header and layout. The questions are the same for all of them; each folder has its own template.pdf, layout.json and form.ts,
// and passes in what is specific to that office. All layouts use the same place names.
//
// Homes only. Left blank, and therefore not in the layouts: sections V-VII (non-residential and mixed use), the block for people
// who can't read or write, the tax number and agricultural register, and what the tax office fills in (zone, rank, officer).
// The paper has room for three owners; with more, it asks for a second declaration.

import { COUNTIES, ROMANIAN_IDS, isAlwaysTrue, hasChosen, showOnlyWhen, createOption } from '@formulare/engine/kit';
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

export const isBuilt: When = (answers) => answers.origin === 'built';
export const isHouse: When = (answers) => answers.kind === 'house';
export const isRepresented: When = (answers) => Boolean(answers.represented);
export const isExempt: When = (answers) => answers.exempt === 'yes';
export const isLivingAbroad: When = (answers) => answers.owner1_lives === 'abroad';
const isFlat: When = (answers) => answers.kind === 'flat';

const YES_NO_OPTIONS = [createOption('yes', 'Da'), createOption('no', 'Nu')];

// ---- Addresses. The questions and the places on paper are separate, because an address is often one we already know.

const INSIDE = ['street', 'number', 'building', 'entrance', 'floor', 'apartment'] as const;
type Address = Partial<Record<(typeof INSIDE)[number] | 'postcode' | 'city' | 'county', string>>;

// ---- The home, and the table with a column for each kind of building

const WALLS = [
  createOption('fired', 'Beton armat sau cărămidă arsă', undefined, 'Sau alt material obținut prin tratament termic sau chimic, de exemplu BCA'),
  createOption('raw', 'Lemn, piatră naturală, cărămidă nearsă sau vălătuci', undefined, 'Sau alt material netratat termic sau chimic, de exemplu chirpici'),
];
const INSTALLATIONS = ['water', 'sewage', 'electricity', 'heating'];
const ROOMS: [value: string, label: string, hint: string, title: string][] = [
  ['annex', 'O anexă', 'Clădire separată de locuință: garaj, magazie, bucătărie de vară', 'Anexa'],
  ['living', 'Camere în care se locuiește, la subsol, demisol sau mansardă', '', 'Camerele de la subsol, demisol sau mansardă'],
  ['storage', 'Alte încăperi la subsol, demisol sau mansardă', 'Folosite pentru altceva decât locuit: boxă, pivniță', 'Celelalte încăperi de la subsol, demisol sau mansardă'],
];

/** Which of the user's buildings goes in a column of the table. */
const COLUMNS: Record<string, { what: string; applies: When }> = {
  a: { what: 'home', applies: (answers) => answers.home_walls === 'fired' },
  b: { what: 'home', applies: (answers) => answers.home_walls === 'raw' },
  c: { what: 'annex', applies: (answers) => hasRoom('annex')(answers) && answers.annex_walls === 'fired' },
  d: { what: 'annex', applies: (answers) => hasRoom('annex')(answers) && answers.annex_walls === 'raw' },
  e: { what: 'living', applies: hasRoom('living') },
  f: { what: 'storage', applies: hasRoom('storage') },
};
const tableFields = Object.entries(COLUMNS).flatMap(([column, { what, applies }]) => [
  createTickedPair(`${column}_installations`, (answers) => (applies(answers) ? hasAllInstallations(answers, what) : undefined)),
  createWrittenField(`${column}_usable`, (answers) => (applies(answers) ? answers[`${what}_usable`] : undefined)),
  createWrittenField(`${column}_built`, (answers) => (applies(answers) ? answers[`${what}_built`] : undefined)),
]);

/**
 * Creates the opposite of a condition.
 */
export function negateCondition(
  /** The condition to turn around. */
  when: When,
): When {
  return (answers) => !when(answers);
}

/**
 * Creates the building tax declaration of one office. The questions are the same for all offices.
 */
export function createBuildingTaxForm(
  /** What is specific to the office: its name, where its homes are, its papers and its layout. */
  office: Office,
): Form {
  const getHomeAddress = (answers: Data): Address => {
    const { street, number, ...flatParts } = getTypedStreet(answers, 'home');
    return { street, number, ...(isFlat(answers) ? flatParts : {}), postcode: undefined, city: office.city, county: office.county };
  };

  // ---- Owners

  const hasOwner = (ownerNumber: number): When => (answers) => ownerNumber === 1 || Number(answers.coowners ?? 0) >= ownerNumber - 1;
  const getOwnAddress = (answers: Data, personKey: string): Address => {
    if (answers[`${personKey}_lives`] === 'home') return { ...getHomeAddress(answers), postcode: answers[`${personKey}_postcode`] };
    if (answers[`${personKey}_lives`] === 'owner1') return getOwnAddress(answers, 'owner1');
    return answers[`${personKey}_lives`] === 'other' ? getTypedAddress(answers, personKey) : {};
  };
  const getMailAddress = (answers: Data, personKey: string): Address => {
    const mailChoice = answers[`${personKey}_mail`];
    if (mailChoice === 'own') return getOwnAddress(answers, personKey);
    if (mailChoice === 'home') return getHomeAddress(answers);
    if (mailChoice === 'owner1') return getMailAddress(answers, 'owner1');
    return mailChoice === 'other' ? { ...getTypedStreet(answers, `${personKey}_mail`), city: answers[`${personKey}_mail_city`] } : {};
  };
  /** The mail address has no place for the county, so the sector goes next to the city. */
  const getMailLine = (answers: Data, personKey: string): Address => {
    const address = getMailAddress(answers, personKey);
    return /^sector/i.test(address.county ?? '') ? { ...address, city: `${address.city}, ${address.county}` } : address;
  };

  const createOwnerPlaces = (ownerNumber: number): Field[] => {
    const personKey = `owner${ownerNumber}`;
    const applies = hasOwner(ownerNumber);
    const getIfApplies = (get: (answers: Data) => Address) => (answers: Data) => (applies(answers) ? get(answers) : {});
    return [
      ...createAddressPlaces(personKey, [...INSIDE, 'postcode', 'city', 'county'], getIfApplies((answers) => getOwnAddress(answers, personKey))),
      createWrittenField(`${personKey}_country`, (answers) => (applies(answers) && getOwnAddress(answers, personKey).city ? 'România' : undefined)),
      ...createAddressPlaces(`${personKey}_mail`, [...INSIDE, 'postcode', 'city'], getIfApplies((answers) => getMailLine(answers, personKey))),
      createTickedField(`${personKey}_has_cnp`, (answers) => applies(answers) && !answers[`${personKey}_noCnp`] && Boolean(answers[`${personKey}_cnp`])),
    ];
  };
  const createIdentityFields = (personKey: string, isSelf: boolean): Field[] => [
    { key: `${personKey}_lastName`, label: 'Numele', w: 3, req: true, pdf: `${personKey}_last_name`, auto: isSelf ? 'family-name' : undefined },
    { key: `${personKey}_firstName`, label: 'Prenumele', w: 3, req: true, pdf: `${personKey}_first_name`, auto: isSelf ? 'given-name' : undefined },
    { key: `${personKey}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: `${personKey}_cnp`, show: (answers) => !answers[`${personKey}_noCnp`] },
    { key: `${personKey}_noCnp`, type: 'check', label: isSelf ? 'Nu am CNP' : 'Nu are CNP', hint: 'Veți scrie codul fiscal de mână, pe declarația tipărită.' },
  ];
  const createContactFields = (ownerNumber: number): Field[] => {
    const personKey = `owner${ownerNumber}`;
    const isSelf = ownerNumber === 1;
    const isMailedElsewhere: When = (answers) => answers[`${personKey}_mail`] === 'other';
    return [
      { key: `${personKey}_mail`, type: 'choice', label: isSelf ? 'Unde vreți să primiți scrisorile?' : 'Unde vrea să primească scrisorile?', req: true, options: [
        { ...createOption('own', 'La adresa din buletin'), show: (answers) => answers[`${personKey}_lives`] !== 'abroad' },
        ...(isSelf ? [{ ...createOption('home', 'La locuința declarată'), show: (answers: Data) => answers.owner1_lives !== 'home' }] : [createOption('owner1', 'La aceeași adresă ca dvs.')]),
        createOption('other', 'La altă adresă'),
      ] },
      { key: `${personKey}_mail_city`, label: 'Localitatea', req: true, show: isMailedElsewhere, hint: 'Ex.: București, sector 3' },
      ...createStreetFields(`${personKey}_mail`, isMailedElsewhere, false),
      createPostcodeField(`${personKey}_mail`, isMailedElsewhere, false),
      { key: `${personKey}_emailOnly`, type: 'choice', label: isSelf ? 'Sunteți de acord să primiți actele fiscale doar pe e-mail?' : 'Este de acord să primească actele fiscale doar pe e-mail?', req: true,
        hint: 'Pe formular: „actele administrative fiscale să-mi fie comunicate exclusiv la adresa de poștă electronică”.',
        options: [createOption('yes', 'Da', `${personKey}_email_only_yes`), createOption('no', 'Nu', `${personKey}_email_only_no`)] },
      ...(isSelf && office.hasEmailReply ? [{
        key: 'emailReply', type: 'choice', label: 'Vreți răspunsul la această declarație pe e-mail?', req: true,
        hint: 'Dacă alegeți „Da”, declarați și că: anunțați primăria dacă se schimbă adresa de e-mail; sunteți de acord să vă trimită acolo informații, date personale, clarificări și completări; știți că nu răspunde dacă adresa este greșită sau serverul de e-mail nu merge.',
        options: [createOption('yes', 'Da', 'email_reply'), createOption('no', 'Nu')],
      } satisfies Field] : []),
      { key: `${personKey}_email`, label: 'E-mail', w: 3, check: 'email', pdf: `${personKey}_email`, auto: isSelf ? 'email' : undefined, req: (answers) => answers[`${personKey}_emailOnly`] === 'yes' || (isSelf && answers.emailReply === 'yes') },
      { key: `${personKey}_phone`, label: 'Telefon', w: 3, check: 'phone', tel: true, pdf: `${personKey}_phone`, auto: isSelf ? 'tel' : undefined },
    ];
  };
  const createShareField = (personKey: string, label: string): Field => ({ key: `${personKey}_share`, label, w: 3, hint: 'Ex.: 1/2. Lăsați gol dacă actul nu spune.' });
  const createCoownerSteps = (ownerNumber: number): Step[] => {
    const personKey = `owner${ownerNumber}`;
    const applies = hasOwner(ownerNumber);
    const group = ownerNumber === 2 ? 'Celălalt proprietar' : 'Al treilea proprietar';
    return [
      {
        group, title: ownerNumber === 2 ? 'Cine este celălalt proprietar?' : 'Cine este al treilea proprietar?', show: applies,
        sections: [
          { fields: showOnlyWhen(applies, [...createIdentityFields(personKey, false), createShareField(personKey, 'Ce parte din locuință are?')]) },
          { fields: showOnlyWhen(applies, [{ key: `${personKey}_lives`, type: 'choice', label: 'Ce adresă are în buletin?', req: true, options: [
            createOption('owner1', 'Aceeași ca dvs.'), { ...createOption('home', 'Locuința declarată'), show: (answers) => answers.owner1_lives !== 'home' }, createOption('other', 'Altă adresă'),
          ] }]) },
          { fields: createAddressFields(personKey, (answers) => applies(answers) && answers[`${personKey}_lives`] === 'other') },
        ],
      },
      { group, title: ownerNumber === 2 ? 'Cum poate fi contactat celălalt proprietar?' : 'Cum poate fi contactat al treilea proprietar?', show: applies, sections: [{ fields: showOnlyWhen(applies, createContactFields(ownerNumber)) }] },
    ];
  };

  // ---- The identity document of whoever signs

  const createIdentityDocumentFields = (personKey: string, applies: When): Field[] => showOnlyWhen(applies, [
    { key: `${personKey}_idType`, label: 'Ce act este?', type: 'select', req: true, options: ROMANIAN_IDS },
    { key: `${personKey}_idSeries`, label: 'Seria', w: 3, hint: 'Ex.: RK. Lăsați gol dacă nu are.' },
    { key: `${personKey}_idNumber`, label: 'Numărul', w: 3, req: true, hint: 'Ex.: 123456' },
    { key: `${personKey}_idIssuer`, label: 'Eliberat de', w: 3, req: true, hint: 'Instituția scrisă pe act. Ex.: SPCLEP' },
    { key: `${personKey}_idDate`, label: 'La data de', type: 'date', w: 3, req: true, hint: 'Începutul valabilității' },
  ]);
  const getSigner = (answers: Data) => (isRepresented(answers) ? 'representative' : 'owner1');

  // ---- Attached papers

  const getApplicablePapers = (answers: Data) => office.papers.filter((paper) => !paper.show || paper.show(answers));
  const createPaperLine = (lineNumber: number): Field => createWrittenField(`paper${lineNumber}`, (answers) => getApplicablePapers(answers)
    .filter((paper) => hasChosen(answers, 'papers', paper.value)).filter((_, paperIndex) => paperIndex % office.paperLines === lineNumber - 1).map((paper) => paper.onPaper).join(', ') || undefined);

  return {
    prepare: [
      'Buletinul',
      'Actul locuinței: contractul, certificatul de moștenitor sau procesul-verbal de recepție',
      'Schița (releveul) sau alt act în care scrie suprafața',
      'Dacă aveți locuința împreună cu altcineva: și buletinul acelei persoane',
    ],
    fileName: (answers) => `impozit-locuinta-${answers.owner1_lastName || 'declaratie'}`,
    defaults: () => ({ owner1_idType: 'CI', representative_idType: 'CI' }),
    steps: [
      {
        group: 'Locuința', title: 'Unde este locuința?',
        intro: `Doar pentru locuințe din ${office.area}. Dacă în clădire este și o firmă, fie și numai cu sediul, sau dacă o folosiți pentru altceva decât locuit, acest formular nu vi se potrivește: cereți declarația pe hârtie la ${office.name}.`,
        sections: [{ fields: [
          { key: 'kind', type: 'choice', label: 'Ce declarați?', req: true, options: [createOption('flat', 'Un apartament'), createOption('house', 'O casă')] },
          { key: 'home_street', label: 'Strada', w: 4, req: true, pdf: 'home_street' },
          { key: 'home_number', label: 'Nr.', w: 2, req: true, pdf: 'home_number' },
          ...showOnlyWhen(isFlat, [
            { key: 'home_building', label: 'Bloc', w: 3, pdf: 'home_building' },
            { key: 'home_entrance', label: 'Scara', w: 3, pdf: 'home_entrance' },
            { key: 'home_floor', label: 'Etaj', w: 3, pdf: 'home_floor', hint: 'Ex.: 3, sau P pentru parter' },
            { key: 'home_apartment', label: 'Apart.', w: 3, req: true, pdf: 'home_apartment' },
          ]),
          ...(office.hasResidentialBox ? [createTickedField('residential', (answers) => Boolean(answers.kind))] : []),
        ] }],
      },
      {
        group: 'Locuința', title: 'Cum ați obținut-o?',
        sections: [{ fields: [
          { key: 'origin', type: 'choice', label: 'Cum a devenit a dvs.?', req: true, options: [
            createOption('bought', 'Am cumpărat-o', undefined, 'Luați datele din contractul de vânzare-cumpărare'),
            createOption('built', 'Am construit-o', undefined, 'Luați datele din procesul-verbal de recepție'),
            createOption('received', 'Am moștenit-o sau am primit-o', undefined, 'Luați datele din certificatul de moștenitor, actul de donație sau hotărârea judecătorească'),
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
            createOption('water', 'Apă'), createOption('sewage', 'Canalizare'), createOption('electricity', 'Electricitate'), createOption('heating', 'Încălzire'), createNoneOption('Nimic din listă'),
          ] },
          { key: 'home_year', label: 'Anul construirii', w: 3, req: true, check: 'number', numeric: true, pdf: 'home_year', hint: 'Îl găsiți de obicei în certificatul energetic.' },
          { key: 'bigBlock', type: 'choice', label: 'Este într-un bloc cu mai mult de 3 etaje și 8 apartamente?', req: true, show: isFlat,
            options: [createOption('yes', 'Da', 'big_block_yes'), createOption('no', 'Nu', 'big_block_no')], derive: { when: isHouse, get: () => 'no' } },
        ] }],
      },
      {
        group: 'Locuința', title: 'Ce suprafață are?', intro: 'Scrieți ce găsiți în acte. Una dintre cele două suprafețe este de ajuns.',
        sections: [
          { fields: createAreaFields('home', isAlwaysTrue) },
          { fields: [{ key: 'extras', type: 'multi', label: 'Mai aveți ceva la aceeași adresă?', req: true, hint: 'Pe declarație, acestea se scriu separat de locuință.', options: [
            createNoneOption('Nu, nimic altceva'), ...ROOMS.map(([value, label, hint]) => createOption(value, label, undefined, hint || undefined)),
          ] }] },
          ...ROOMS.map(([room, , , title]) => ({ title, fields: [
            ...(room === 'annex' ? showOnlyWhen(hasRoom(room), [{ key: 'annex_walls', type: 'choice', label: 'Din ce sunt pereții exteriori?', req: true, options: WALLS }]) : []),
            ...showOnlyWhen(hasRoom(room), [{ key: `${room}_installations`, type: 'choice', label: 'Are toate patru: apă, canalizare, electricitate și încălzire?', req: true, options: YES_NO_OPTIONS }]),
            ...createAreaFields(room, hasRoom(room)),
          ] })),
          { fields: tableFields },
        ],
      },
      {
        group: 'Datele dvs.', title: 'Cine sunteți?',
        sections: [
          { fields: [
            ...createIdentityFields('owner1', true),
            { key: 'coowners', type: 'choice', label: 'Mai are cineva locuința împreună cu dvs.?', req: true, hint: 'De exemplu soțul sau soția. Dacă sunteți mai mult de trei proprietari, este nevoie de încă o declarație pentru ceilalți.',
              options: [createOption('0', 'Nu'), createOption('1', 'Încă o persoană'), createOption('2', 'Încă două')] },
            { ...createShareField('owner1', 'Ce parte din locuință aveți dvs.?'), show: hasOwner(2) },
          ] },
          { fields: [{ key: 'represented', type: 'check', label: 'Completez pentru altcineva, ca împuternicit', hint: 'Scrieți peste tot datele proprietarului. Pe ale dvs. le cerem separat, mai târziu.' }] },
          { fields: [
            ...[1, 2, 3].flatMap(createOwnerPlaces),
            createWrittenField('owner1_share', (answers) => (answers.coowners === '0' ? '100%' : hasOwner(2)(answers) ? answers.owner1_share : undefined)),
            ...[2, 3].map((ownerNumber) => createWrittenField(`owner${ownerNumber}_share`, (answers) => (hasOwner(ownerNumber)(answers) ? answers[`owner${ownerNumber}_share`] : undefined))),
          ] },
        ],
      },
      {
        group: 'Datele dvs.', title: 'Ce adresă aveți în buletin?',
        sections: [{ fields: [
          { key: 'owner1_lives', type: 'choice', label: 'Adresa din buletin', req: true, options: [createOption('home', 'Este chiar locuința declarată'), createOption('other', 'Este altă adresă din România'), createOption('abroad', 'Locuiesc în altă țară')] },
          ...createAddressFields('owner1', (answers) => answers.owner1_lives === 'other', true).filter((field) => field.key !== 'owner1_postcode'),
          createPostcodeField('owner1', (answers) => answers.owner1_lives === 'home' || answers.owner1_lives === 'other', true),
          { key: 'foreignAddress', label: 'Adresa completă, cu țara', req: true, show: isLivingAbroad, pdf: 'foreign_address' },
        ] }],
      },
      { group: 'Datele dvs.', title: 'Cum vă poate contacta primăria?', sections: [{ fields: [
        ...createContactFields(1),
        ...(office.hasEmailReply ? [
          ...['email_changes', 'email_consent', 'email_liability'].map((placeName) => createTickedField(placeName, (answers) => answers.emailReply === 'yes')),
          { ...createWrittenField('email_reply_address', (answers) => (answers.emailReply === 'yes' ? answers.owner1_email : undefined)), check: 'email' as const },
        ] : []),
      ] }] },
      { group: 'Datele dvs.', title: 'Ce scrie pe actul dvs. de identitate?', show: negateCondition(isRepresented), sections: [{ fields: createIdentityDocumentFields('owner1', negateCondition(isRepresented)) }] },
      ...createCoownerSteps(2),
      ...createCoownerSteps(3),
      {
        group: 'Împuternicitul', title: 'Cine este împuternicitul?', intro: 'Datele persoanei care semnează și depune declarația.', show: isRepresented,
        sections: [
          { fields: showOnlyWhen(isRepresented, [
            { key: 'representative_lastName', label: 'Numele', w: 3, req: true, pdf: 'representative_last_name' },
            { key: 'representative_firstName', label: 'Prenumele', w: 3, req: true, pdf: 'representative_first_name' },
            { key: 'representative_cnp', label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: 'representative_cnp' },
            { key: 'representative_phone', label: 'Telefon', w: 3, check: 'phone', tel: true, pdf: 'representative_phone' },
            { key: 'representative_email', label: 'E-mail', w: 3, check: 'email', pdf: 'representative_email' },
          ]) },
          { title: 'Actul de identitate', fields: createIdentityDocumentFields('representative', isRepresented) },
          { fields: [
            createWrittenField('id_type', (answers) => (answers[`${getSigner(answers)}_idNumber`] ? answers[`${getSigner(answers)}_idType`] : undefined)),
            createWrittenField('id_series', (answers) => answers[`${getSigner(answers)}_idSeries`]),
            createWrittenField('id_number', (answers) => answers[`${getSigner(answers)}_idNumber`]),
            createWrittenField('id_issuer', (answers) => answers[`${getSigner(answers)}_idIssuer`]),
            createWrittenField('id_date', (answers) => formatDate(answers[`${getSigner(answers)}_idDate`])),
          ] },
        ],
      },
      {
        group: 'Împuternicitul', title: 'Ce adresă are împuternicitul?', show: isRepresented,
        sections: [{ fields: [
          ...createAddressFields('representative', isRepresented),
          ...createAddressPlaces('representative', [...INSIDE, 'postcode', 'city', 'county'], (answers) => (isRepresented(answers) ? getTypedAddress(answers, 'representative') : {})),
          createWrittenField('representative_country', (answers) => (isRepresented(answers) && getTypedAddress(answers, 'representative').city ? 'România' : undefined)),
        ] }],
      },
      {
        group: 'Ultimele întrebări', title: 'Mai avem două întrebări',
        sections: [{ fields: [
          { key: 'exempt', type: 'choice', label: 'Aveți dreptul la scutire sau reducere de impozit pentru locuință?', req: true, options: [createOption('no', 'Nu', 'exempt_no'), createOption('yes', 'Da', 'exempt_yes')] },
          { key: 'exemptionShare', label: 'Cât este scutirea sau reducerea?', w: 3, show: isExempt, pdf: 'exemption_share', hint: 'Ex.: 100%' },
          { key: 'exemptionCapacity', label: 'În ce calitate o primiți?', w: 3, req: true, show: isExempt, pdf: 'exemption_capacity', hint: 'Ex.: persoană cu handicap grav' },
          { key: 'papers', type: 'multi', label: 'Ce acte atașați?', hint: 'Le trecem pe declarație.', req: true, options: office.papers.map((paper) => ({ value: paper.value, label: paper.label, hint: paper.hint, show: paper.show })) },
          ...Array.from({ length: office.paperLines }, (_, lineIndex) => createPaperLine(lineIndex + 1)),
        ] }],
      },
      {
        group: 'Gata', title: 'Descărcați declarația', final: true,
        sections: [{ title: 'Ultimul detaliu', fields: [
          { key: 'signingToday', type: 'quick', label: 'Semnez astăzi', set: () => ({ signingDate: getToday() }) },
          { key: 'signingDate', label: 'Data semnării', type: 'date', long: true, req: true, pdf: 'signing_date' },
        ] }],
      },
    ],
    after: (answers) => [
      `Tipăriți declarația și semnați-o ${office.signAt}, la „Semnătura ${isRepresented(answers) ? 'împuternicitului' : 'contribuabilului'}”.`,
      ...([1, 2, 3].some((ownerNumber) => hasOwner(ownerNumber)(answers) && answers[`owner${ownerNumber}_noCnp`]) ? ['Pentru proprietarul fără CNP: bifați de mână ce fel de cod fiscal are și scrieți-l în căsuțele de pe prima pagină.'] : []),
      'Certificați copiile atașate: scrieți pe ele „Conform cu originalul” și semnați.',
      `Depuneți-o la ${office.name}, împreună cu actele de mai jos.`,
      ...(office.after ?? []),
      'Lăsați goale numărul de rol, registrul agricol, secțiunile V–VII și ultimul tabel, care este pentru organul fiscal.',
    ],
    attachments: (answers) => getApplicablePapers(answers).map((paper) => (paper.hint ? `${paper.label}. ${paper.hint}` : paper.label)),
  };
}

/**
 * Creates the option that rules out all the others, such as "Nothing from the list".
 */
function createNoneOption(
  /** What the option says. */
  label: string,
): Option {
  return { ...createOption('none', label), exclusive: true };
}

/**
 * Creates an answer that is only written on paper, never asked.
 */
function createWrittenField(
  /** The place on paper, as named in the layouts. */
  placeName: string,
  /** Works out the text from the answers; undefined leaves the place empty. */
  get: (answers: Data) => string | undefined,
): Field {
  return { key: `paper_${placeName}`, label: placeName, pdf: placeName, derive: { when: isAlwaysTrue, get } };
}

/**
 * Creates a box on paper that is ticked when a condition holds, never asked.
 */
function createTickedField(
  /** The place on paper, as named in the layouts. */
  placeName: string,
  /** When the box is ticked. */
  when: When,
): Field {
  return { key: `paper_${placeName}`, label: placeName, type: 'choice', options: [createOption('yes', 'Da', placeName)], derive: { when: isAlwaysTrue, get: (answers) => (when(answers) ? 'yes' : undefined) } };
}

/**
 * Creates a pair of Yes/No boxes on paper, never asked.
 */
function createTickedPair(
  /** The place on paper; the boxes are `<place>_yes` and `<place>_no`. */
  placeName: string,
  /** Works out which box to tick; `undefined` ticks neither. */
  get: (answers: Data) => boolean | undefined,
): Field {
  return {
    key: `paper_${placeName}`, label: placeName, type: 'choice', options: [createOption('yes', 'Da', `${placeName}_yes`), createOption('no', 'Nu', `${placeName}_no`)],
    derive: { when: isAlwaysTrue, get: (answers) => ({ true: 'yes', false: 'no' })[String(get(answers))] },
  };
}

/**
 * Formats a complete date as DD.MM.YYYY, or undefined if it is not complete.
 */
function formatDate(
  /** The date as YYYY-MM-DD. */
  isoDate = '',
) {
  return /^\d{4}-\d\d-\d\d$/.test(isoDate) ? isoDate.split('-').reverse().join('.') : undefined;
}

/**
 * Gets today's date in the local time zone, as YYYY-MM-DD.
 */
function getToday() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((datePart) => String(datePart).padStart(2, '0')).join('-');
}

/**
 * Creates the condition that the county of an address is Bucharest.
 */
function isBucharest(
  /** The prefix of the address keys, such as `owner1` for `owner1_county`. */
  addressKey: string,
): When {
  return (answers) => /^bucure[sșş]ti$/i.test(String(answers[`${addressKey}_county`] ?? '').trim());
}

/**
 * Creates the questions from the street to the apartment.
 */
function createStreetFields(
  /** The prefix of the address keys, such as `owner1` for `owner1_street`. */
  addressKey: string,
  /** When the address is asked at all. */
  applies: When,
  /** Whether it is the user's own address, which the browser may fill in. */
  isSelf: boolean,
): Field[] {
  return showOnlyWhen(applies, [
    { key: `${addressKey}_street`, label: 'Strada', w: 4, auto: isSelf ? 'address-line1' : undefined, hint: 'Lăsați gol dacă localitatea nu are străzi.' },
    { key: `${addressKey}_number`, label: 'Nr.', w: 2, req: true },
    { key: `${addressKey}_building`, label: 'Bloc', w: 3 },
    { key: `${addressKey}_entrance`, label: 'Scara', w: 3 },
    { key: `${addressKey}_floor`, label: 'Etaj', w: 3 },
    { key: `${addressKey}_apartment`, label: 'Apart.', w: 3 },
  ]);
}

/**
 * Creates the postcode question of an address.
 */
function createPostcodeField(
  /** The prefix of the address keys, such as `owner1` for `owner1_postcode`. */
  addressKey: string,
  /** When the address is asked at all. */
  applies: When,
  /** Whether it is the user's own address, which the browser may fill in. */
  isSelf: boolean,
): Field {
  return { key: `${addressKey}_postcode`, label: 'Cod poștal', w: 3, numeric: true, show: applies, auto: isSelf ? 'postal-code' : undefined };
}

/**
 * Creates the questions for a full address in Romania: county, town or sector, street to apartment, and postcode.
 */
function createAddressFields(
  /** The prefix of the address keys, such as `owner1` for `owner1_street`. */
  addressKey: string,
  /** When the address is asked at all. */
  applies: When,
  /** Whether it is the user's own address, which the browser may fill in. */
  isSelf = false,
): Field[] {
  return [
    ...showOnlyWhen(applies, [
      { key: `${addressKey}_county`, label: 'Județul', w: 3, req: true, suggest: COUNTIES },
      { key: `${addressKey}_city`, label: 'Localitatea', w: 3, req: true, show: negateCondition(isBucharest(addressKey)) },
      { key: `${addressKey}_sector`, label: 'Sectorul', w: 3, req: true, check: 'sector', numeric: true, show: isBucharest(addressKey) },
    ]),
    ...createStreetFields(addressKey, applies, isSelf),
    createPostcodeField(addressKey, applies, isSelf),
  ];
}

/**
 * Gets the street to apartment and the postcode, as the user typed them.
 */
function getTypedStreet(
  /** The user's answers. */
  answers: Data,
  /** The prefix of the address keys, such as `owner1` for `owner1_street`. */
  addressKey: string,
): Address {
  return Object.fromEntries([...INSIDE, 'postcode'].map((part) => [part, answers[`${addressKey}_${part}`]]));
}

/**
 * Gets a full address as the user typed it. In Bucharest the sector goes under the county.
 */
function getTypedAddress(
  /** The user's answers. */
  answers: Data,
  /** The prefix of the address keys, such as `owner1` for `owner1_street`. */
  addressKey: string,
): Address {
  return {
    ...getTypedStreet(answers, addressKey),
    ...(isBucharest(addressKey)(answers) ? { city: 'București', county: answers[`${addressKey}_sector`] ? `Sector ${answers[`${addressKey}_sector`]}` : undefined } : { city: answers[`${addressKey}_city`], county: answers[`${addressKey}_county`] }),
  };
}

/**
 * Creates the fields that write an address in its places on paper.
 */
function createAddressPlaces(
  /** The prefix of the places on paper, such as `owner1_mail`. */
  prefix: string,
  /** The parts of the address that have a place on this paper. */
  parts: (keyof Address)[],
  /** Works out the address from the answers. */
  get: (answers: Data) => Address,
): Field[] {
  return parts.map((part) => createWrittenField(`${prefix}_${part}`, (answers) => get(answers)[part]));
}

/**
 * Creates the condition that the user has a given kind of room besides the home.
 */
function hasRoom(
  /** The kind of room, such as `annex`. */
  room: string,
): When {
  return (answers) => hasChosen(answers, 'extras', room);
}

/**
 * Creates the two area questions of a building; one of them is enough.
 */
function createAreaFields(
  /** The building the areas are for, such as `home`; it prefixes the keys. */
  what: string,
  /** When the areas are asked. */
  applies: When,
): Field[] {
  return showOnlyWhen(applies, [
    { key: `${what}_built`, label: 'Suprafața construită desfășurată (m²)', w: 3, check: 'number', numeric: true, req: (answers) => !answers[`${what}_usable`], hint: 'Toate nivelurile, cu tot cu pereți' },
    { key: `${what}_usable`, label: 'Suprafața utilă (m²)', w: 3, check: 'number', numeric: true, req: (answers) => !answers[`${what}_built`], hint: 'Fără pereți' },
  ]);
}

/**
 * Gets whether a building has all four installations. The paper only has "yes" for all four together.
 */
function hasAllInstallations(
  /** The user's answers. */
  answers: Data,
  /** The building, such as `home`. */
  what: string,
): boolean | undefined {
  if (what === 'home') return answers.installations?.length ? INSTALLATIONS.every((installation) => hasChosen(answers, 'installations', installation)) : undefined;
  return answers[`${what}_installations`] ? answers[`${what}_installations`] === 'yes' : undefined;
}

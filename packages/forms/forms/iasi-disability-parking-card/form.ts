// Request for a parking card for a person with a disability, Iași city hall.
// template.pdf was converted with LibreOffice from the office's own .docx ("Cerere eliberare card legitimatie PH 2024"):
// https://www.primaria-iasi.ro/dm_iasi/portal.nsf/pagini/serviciul+administrare+parcari-00014686?Open
// `pdf` names refer to layout.json. The person with the disability is `self` when they apply themselves, `person` when someone
// applies for them (`representative`): separate questions, so that each one can say whose details it wants.

import { COUNTIES, isAlwaysTrue, combineConditions, isInBucharest, showOnlyWhen, createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, Step, When } from '@formulare/engine/types';

const isForSelf: When = (d) => d.applyingFor === 'self';
const isForOther: When = (d) => d.applyingFor === 'other';

/** An answer that is only written on paper, never asked. */
const createWrittenField = (key: string, pdf: string, get: (data: Data) => string | undefined, extra: Partial<Field> = {}): Field =>
  ({ key, label: key, pdf, derive: { when: isAlwaysTrue, get }, ...extra });

// ---- Questions

const createAddressQuestions = (who: string, show: When): Field[] => showOnlyWhen(show, [
  { key: `${who}_county`, label: 'Județul', w: 3, req: true, suggest: COUNTIES },
  { key: `${who}_city`, label: 'Localitatea', w: 3, req: true, show: (d) => !isInBucharest(who)({ [`${who}_county`]: d[`${who}_county`] }) },
  { key: `${who}_sector`, label: 'Sectorul', w: 3, req: true, check: 'sector', numeric: true, show: isInBucharest(who) },
  { key: `${who}_street`, label: 'Strada', w: 4, hint: 'Lăsați gol dacă localitatea nu are străzi.', auto: who === 'person' ? undefined : 'address-line1' },
  { key: `${who}_number`, label: 'Nr.', w: 2 },
  { key: `${who}_building`, label: 'Bloc', w: 2 },
  { key: `${who}_entrance`, label: 'Scara', w: 2 },
  { key: `${who}_floor`, label: 'Etaj', w: 2 },
  { key: `${who}_apartment`, label: 'Apart.', w: 2 },
  { key: `${who}_postcode`, label: 'Cod poștal', w: 4, numeric: true },
]);

const createContactFields = (who: string, show: When): Field[] => showOnlyWhen(show, [
  { key: `${who}_phone`, label: 'Telefon', w: 3, req: who !== 'person', check: 'phone', tel: true, auto: who === 'person' ? undefined : 'tel' },
  { key: `${who}_email`, label: 'E-mail', w: 3, check: 'email', auto: who === 'person' ? undefined : 'email' },
]);

const createPersonSteps = (who: 'self' | 'person', group: string, titles: [string, string, string], show: When): Step[] => [
  {
    group, title: titles[0], show,
    sections: [{ fields: [
      ...showOnlyWhen(show, [
        { key: `${who}_name`, label: 'Numele și prenumele', req: true, hint: 'Ca în buletin sau în certificatul de naștere', auto: who === 'self' ? 'name' : undefined },
        { key: `${who}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true },
      ]),
      ...createContactFields(who, show),
    ] }],
  },
  { group, title: titles[1], show, intro: 'Adresa din buletin.', sections: [{ fields: createAddressQuestions(who, show) }] },
  {
    group, title: titles[2], show, intro: 'Certificatul de încadrare în grad de handicap.',
    sections: [{ fields: showOnlyWhen(show, [
      { key: `${who}_certificateNumber`, label: 'Numărul', w: 3, req: true },
      { key: `${who}_certificateSeries`, label: 'Seria', w: 3, hint: 'Dacă are' },
      { key: `${who}_certificateDate`, label: 'Data certificatului', type: 'date', w: 3, req: true },
    ]) }],
  },
];

// ---- Paper

/** Whose answers go in a section of the paper. Undefined: the section stays empty. */
type Source = (data: Data) => string | undefined;
const getPerson: Source = (d) => (isForSelf(d) ? 'self' : isForOther(d) ? 'person' : undefined);
const getRepresentative: Source = (d) => (isForOther(d) ? 'representative' : undefined);
const getRepresentativeHome: Source = (d) => (isForOther(d) && d.representative_sameAddress ? (d.representative_sameAddress === 'yes' ? 'person' : 'representative') : undefined);

const getAnswerOf = (d: Data, who: Source, part: string) => {
  const from = who(d);
  return from && String(d[`${from}_${part}`] ?? '').trim();
};
const getPlaceOf = (d: Data, who: Source, part: string) => {
  const bucharest = isInBucharest(who(d) ?? '')(d);
  if (bucharest && part === 'city') return 'București';
  if (bucharest && part === 'county') return getAnswerOf(d, who, 'sector') ? `Sector ${getAnswerOf(d, who, 'sector')}` : '';
  return getAnswerOf(d, who, part);
};

/**
 * Some dotted lines are only a centimetre long. An answer that would be unreadably small there is written as "*",
 * and in full in the empty space next to the address.
 */
const createHomeFields = (section: string, who: Source, room: Record<string, number>): Field[] => {
  const names: Record<string, string> = { city: 'localitatea', county: 'județul', street: 'str.', number: 'nr.', building: 'bl.' };
  const isLong = (d: Data, part: string) => (getPlaceOf(d, who, part)?.length ?? 0) > (room[part] ?? Infinity);
  return [
    ...['city', 'county', 'street', 'number', 'building', 'entrance', 'floor', 'apartment', 'postcode'].map((part) =>
      createWrittenField(`paper_${section}_${part}`, `${section}_${part}`, (d) => (isLong(d, part) ? '*' : getPlaceOf(d, who, part)))),
    createWrittenField(`paper_${section}_note`, `${section}_address_note`, (d) => {
      const long = Object.keys(names).filter((part) => isLong(d, part));
      return long.length ? `* ${long.map((part) => `${names[part]} ${getPlaceOf(d, who, part)}`).join(', ')}` : undefined;
    }),
  ];
};

const formatDate = (iso: unknown) => (/^\d{4}-\d\d-\d\d$/.test(String(iso)) ? String(iso).split('-').reverse().join('.') : '');
/** In the order the paper asks for: number/series/date. */
const getCertificate = (d: Data) => {
  const parts = [getAnswerOf(d, getPerson, 'certificateNumber'), getAnswerOf(d, getPerson, 'certificateSeries'), formatDate(getAnswerOf(d, getPerson, 'certificateDate'))];
  return parts.some(Boolean) ? parts.map((p) => p || '-').join(' / ') : undefined;
};
const getAct = (d: Data) => (isForOther(d) && d.act
  ? [d.act, d.actValidity && `valabil: ${d.actValidity}`].filter(Boolean).join(', ') : undefined);
const ACT_ROOM = 13;

const getToday = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};

const form: Form = {
  prepare: [
    'Buletinul persoanei cu dizabilitate sau, pentru un copil, certificatul de naștere',
    'Certificatul de încadrare în grad de handicap',
    'Dacă cereți cardul pentru altcineva: buletinul dvs. și actul care arată că reprezentați persoana',
  ],
  fileName: (d) => ['cerere-card-parcare', getAnswerOf(d, getPerson, 'name')].filter(Boolean).join('-'),
  defaults: () => ({ ...Object.fromEntries(['self', 'person', 'representative'].flatMap((who) => [[`${who}_county`, 'Iași'], [`${who}_city`, 'Iași']])), signingDate: getToday() }),
  unused: [
    'office_registration_number', 'office_registration_date', // filled in by the city hall
    'person_city_rest', 'representative_city_rest', // the end of the line for the town, after the printed explanation
    'signature',
  ],
  steps: [
    {
      group: 'Pentru cine', title: 'Pentru cine cereți cardul?',
      sections: [{ fields: [
        { key: 'applyingFor', type: 'choice', label: 'Cer cardul', req: true, options: [
          createOption('self', 'Pentru mine', undefined, 'Eu am certificatul de încadrare în grad de handicap.'),
          createOption('other', 'Pentru altcineva', undefined, 'Pentru copilul meu, cineva din familie sau o persoană pe care o îngrijesc ori o reprezint.')] },
        { key: 'otherNote', type: 'note', show: isForOther, label: 'Pe formular, partea pentru familie, asistent personal, însoțitor sau tutore este prevăzută pentru persoane cu handicap grav sau accentuat.' },
      ] }],
    },
    ...createPersonSteps('self', 'Datele dvs.', ['Cine sunteți?', 'Unde locuiți?', 'Ce scrie pe certificatul dvs.?'], isForSelf),
    ...createPersonSteps('person', 'Persoana cu dizabilitate', ['Cine este persoana cu dizabilitate?', 'Unde locuiește persoana cu dizabilitate?', 'Ce scrie pe certificatul ei?'], isForOther),
    {
      group: 'Datele dvs.', title: 'Acum, datele dvs.', show: isForOther, intro: 'Ale celui care cere cardul pentru persoana cu dizabilitate.',
      sections: [
        { fields: [
          ...showOnlyWhen(isForOther, [{ key: 'representative_name', label: 'Numele și prenumele dvs.', req: true, auto: 'name' }]),
          ...createContactFields('representative', isForOther),
        ] },
        { title: 'Actul care arată că o reprezentați', fields: showOnlyWhen(isForOther, [
          { key: 'act', label: 'Ce act aveți?', req: true, hint: 'Scrieți și numărul, dacă are. Ex.: Certificat de naștere nr. 123456',
            suggest: ['Certificat de naștere', 'Certificat de căsătorie', 'Hotărâre judecătorească', 'Contract de muncă ca asistent personal'] },
          { key: 'actValidity', label: 'Până când este valabil?', hint: 'Ex.: permanent sau 31.12.2027' },
        ]) },
      ],
    },
    {
      group: 'Datele dvs.', title: 'Unde locuiți dvs.?', show: isForOther, intro: 'Adresa din buletinul dvs.',
      sections: [{ fields: [
        { key: 'representative_sameAddress', type: 'choice', label: 'Aveți aceeași adresă ca persoana cu dizabilitate?', req: true, show: isForOther, options: [createOption('yes', 'Da'), createOption('no', 'Nu')] },
        ...createAddressQuestions('representative', combineConditions(isForOther, (d) => d.representative_sameAddress === 'no')),
      ] }],
    },
    {
      group: 'Gata', title: 'Descărcați cererea', final: true,
      sections: [
        { title: 'Înainte să semnați', fields: [
          { key: 'declarationNote', type: 'note', label: 'Prin semnătură declarați pe propria răspundere că nu ați ridicat cardul de parcare de la altă autoritate și sunteți de acord cu prelucrarea datelor personale. Textul este deja tipărit pe cerere.' },
          { key: 'signingDate', label: 'Data semnării', type: 'date', long: true, w: 3, req: true, pdf: 'signing_date' },
        ] },
        { fields: [
          createWrittenField('paper_name', 'person_name', (d) => getAnswerOf(d, getPerson, 'name')),
          createWrittenField('paper_cnp', 'person_cnp', (d) => getAnswerOf(d, getPerson, 'cnp')),
          ...createHomeFields('person', getPerson, { city: 11, county: 8, street: 10, number: 3, building: 4 }),
          createWrittenField('paper_phone', 'person_phone', (d) => getAnswerOf(d, getPerson, 'phone'), { check: 'phone' }),
          createWrittenField('paper_email', 'person_email', (d) => getAnswerOf(d, getPerson, 'email'), { check: 'email' }),
          createWrittenField('paper_certificate', 'certificate', getCertificate),
          createWrittenField('paper_representative_name', 'representative_name', (d) => getAnswerOf(d, getRepresentative, 'name')),
          ...createHomeFields('representative', getRepresentativeHome, { city: 7, county: 8, street: 9, number: 4, building: 4 }),
          createWrittenField('paper_representative_phone', 'representative_phone', (d) => getAnswerOf(d, getRepresentative, 'phone'), { check: 'phone' }),
          createWrittenField('paper_representative_email', 'representative_email', (d) => getAnswerOf(d, getRepresentative, 'email'), { check: 'email' }),
          createWrittenField('paper_act', 'representative_act', (d) => { const text = getAct(d); return text && text.length > ACT_ROOM ? '*' : text; }),
          createWrittenField('paper_act_note', 'representative_act_note', (d) => { const text = getAct(d); return text && text.length > ACT_ROOM ? `* actul: ${text}` : undefined; }),
        ] },
      ],
    },
  ],
  after: (d) => [
    'Tipăriți cererea și semnați-o.',
    'Depuneți-o la Serviciul Administrare Parcări din Primăria Iași, împreună cu actele de mai jos.',
    `Luați la dvs. originalele: actul de identitate și certificatul de încadrare în grad de handicap${isForOther(d) ? ', plus buletinul dvs. și actul de reprezentare' : ''}. Dacă trimiteți cererea electronic, le arătați când ridicați cardul.`,
  ],
  attachments: (d) => [
    'O fotografie 3/4 cm, tip buletin, a persoanei cu dizabilitate',
    'Copie după certificatul de încadrare în grad de handicap',
    isForOther(d) ? 'Copie după actul de identitate al persoanei cu dizabilitate sau, pentru un copil, după certificatul de naștere' : 'Copie după actul de identitate',
  ],
};

export default form;

// Request for a parking card for a person with a disability, Iași city hall.
// template.pdf was converted with LibreOffice from the office's own .docx ("Cerere eliberare card legitimatie PH 2024"):
// https://www.primaria-iasi.ro/dm_iasi/portal.nsf/pagini/serviciul+administrare+parcari-00014686?Open
// `pdf` names refer to layout.json. The person with the disability is `self` when they apply themselves, `person` when someone
// applies for them (`representative`): separate questions, so that each one can say whose details it wants.

import { COUNTIES, always, and, inBucharest, only, opt } from '@formulare/engine/kit';
import type { Data, Field, Form, Step, When } from '@formulare/engine/types';

const forSelf: When = (d) => d.applyingFor === 'self';
const forOther: When = (d) => d.applyingFor === 'other';

/** An answer that is only written on paper, never asked. */
const written = (key: string, pdf: string, get: (data: Data) => string | undefined, extra: Partial<Field> = {}): Field =>
  ({ key, label: key, pdf, derive: { when: always, get }, ...extra });

// ---- Questions

const address = (who: string, show: When): Field[] => only(show, [
  { key: `${who}_county`, label: 'Județul', w: 3, req: true, suggest: COUNTIES },
  { key: `${who}_city`, label: 'Localitatea', w: 3, req: true, show: (d) => !inBucharest(who)({ [`${who}_county`]: d[`${who}_county`] }) },
  { key: `${who}_sector`, label: 'Sectorul', w: 3, req: true, check: 'sector', numeric: true, show: inBucharest(who) },
  { key: `${who}_street`, label: 'Strada', w: 4, hint: 'Lăsați gol dacă localitatea nu are străzi.', auto: who === 'person' ? undefined : 'address-line1' },
  { key: `${who}_number`, label: 'Nr.', w: 2 },
  { key: `${who}_building`, label: 'Bloc', w: 2 },
  { key: `${who}_entrance`, label: 'Scara', w: 2 },
  { key: `${who}_floor`, label: 'Etaj', w: 2 },
  { key: `${who}_apartment`, label: 'Apart.', w: 2 },
  { key: `${who}_postcode`, label: 'Cod poștal', w: 4, numeric: true },
]);

const contact = (who: string, show: When): Field[] => only(show, [
  { key: `${who}_phone`, label: 'Telefon', w: 3, req: who !== 'person', check: 'phone', tel: true, auto: who === 'person' ? undefined : 'tel' },
  { key: `${who}_email`, label: 'E-mail', w: 3, check: 'email', auto: who === 'person' ? undefined : 'email' },
]);

const personSteps = (who: 'self' | 'person', group: string, titles: [string, string, string], show: When): Step[] => [
  {
    group, title: titles[0], show,
    sections: [{ fields: [
      ...only(show, [
        { key: `${who}_name`, label: 'Numele și prenumele', req: true, hint: 'Ca în buletin sau în certificatul de naștere', auto: who === 'self' ? 'name' : undefined },
        { key: `${who}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true },
      ]),
      ...contact(who, show),
    ] }],
  },
  { group, title: titles[1], show, intro: 'Adresa din buletin.', sections: [{ fields: address(who, show) }] },
  {
    group, title: titles[2], show, intro: 'Certificatul de încadrare în grad de handicap.',
    sections: [{ fields: only(show, [
      { key: `${who}_certificateNumber`, label: 'Numărul', w: 3, req: true },
      { key: `${who}_certificateSeries`, label: 'Seria', w: 3, hint: 'Dacă are' },
      { key: `${who}_certificateDate`, label: 'Data certificatului', type: 'date', w: 3, req: true },
    ]) }],
  },
];

// ---- Paper

/** Whose answers go in a section of the paper. Undefined: the section stays empty. */
type Source = (data: Data) => string | undefined;
const person: Source = (d) => (forSelf(d) ? 'self' : forOther(d) ? 'person' : undefined);
const representative: Source = (d) => (forOther(d) ? 'representative' : undefined);
const representativeHome: Source = (d) => (forOther(d) && d.representative_sameAddress ? (d.representative_sameAddress === 'yes' ? 'person' : 'representative') : undefined);

const answerOf = (d: Data, who: Source, part: string) => {
  const from = who(d);
  return from && String(d[`${from}_${part}`] ?? '').trim();
};
const placeOf = (d: Data, who: Source, part: string) => {
  const bucharest = inBucharest(who(d) ?? '')(d);
  if (bucharest && part === 'city') return 'București';
  if (bucharest && part === 'county') return answerOf(d, who, 'sector') ? `Sector ${answerOf(d, who, 'sector')}` : '';
  return answerOf(d, who, part);
};

/**
 * Some dotted lines are only a centimetre long. An answer that would be unreadably small there is written as "*",
 * and in full in the empty space next to the address.
 */
const homeOnPaper = (section: string, who: Source, room: Record<string, number>): Field[] => {
  const names: Record<string, string> = { city: 'localitatea', county: 'județul', street: 'str.', number: 'nr.', building: 'bl.' };
  const isLong = (d: Data, part: string) => (placeOf(d, who, part)?.length ?? 0) > (room[part] ?? Infinity);
  return [
    ...['city', 'county', 'street', 'number', 'building', 'entrance', 'floor', 'apartment', 'postcode'].map((part) =>
      written(`paper_${section}_${part}`, `${section}_${part}`, (d) => (isLong(d, part) ? '*' : placeOf(d, who, part)))),
    written(`paper_${section}_note`, `${section}_address_note`, (d) => {
      const long = Object.keys(names).filter((part) => isLong(d, part));
      return long.length ? `* ${long.map((part) => `${names[part]} ${placeOf(d, who, part)}`).join(', ')}` : undefined;
    }),
  ];
};

const formatDate = (iso: unknown) => (/^\d{4}-\d\d-\d\d$/.test(String(iso)) ? String(iso).split('-').reverse().join('.') : '');
/** In the order the paper asks for: number/series/date. */
const certificate = (d: Data) => {
  const parts = [answerOf(d, person, 'certificateNumber'), answerOf(d, person, 'certificateSeries'), formatDate(answerOf(d, person, 'certificateDate'))];
  return parts.some(Boolean) ? parts.map((p) => p || '-').join(' / ') : undefined;
};
const act = (d: Data) => (forOther(d) && d.act
  ? [d.act, d.actValidity && `valabil: ${d.actValidity}`].filter(Boolean).join(', ') : undefined);
const ACT_ROOM = 13;

const today = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};

const form: Form = {
  prepare: [
    'Buletinul persoanei cu dizabilitate sau, pentru un copil, certificatul de naștere',
    'Certificatul de încadrare în grad de handicap',
    'Dacă cereți cardul pentru altcineva: buletinul dvs. și actul care arată că reprezentați persoana',
  ],
  fileName: (d) => ['cerere-card-parcare', answerOf(d, person, 'name')].filter(Boolean).join('-'),
  defaults: () => ({ ...Object.fromEntries(['self', 'person', 'representative'].flatMap((who) => [[`${who}_county`, 'Iași'], [`${who}_city`, 'Iași']])), signingDate: today() }),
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
          opt('self', 'Pentru mine', undefined, 'Eu am certificatul de încadrare în grad de handicap.'),
          opt('other', 'Pentru altcineva', undefined, 'Pentru copilul meu, cineva din familie sau o persoană pe care o îngrijesc ori o reprezint.')] },
        { key: 'otherNote', type: 'note', show: forOther, label: 'Pe formular, partea pentru familie, asistent personal, însoțitor sau tutore este prevăzută pentru persoane cu handicap grav sau accentuat.' },
      ] }],
    },
    ...personSteps('self', 'Datele dvs.', ['Cine sunteți?', 'Unde locuiți?', 'Ce scrie pe certificatul dvs.?'], forSelf),
    ...personSteps('person', 'Persoana cu dizabilitate', ['Cine este persoana cu dizabilitate?', 'Unde locuiește persoana cu dizabilitate?', 'Ce scrie pe certificatul ei?'], forOther),
    {
      group: 'Datele dvs.', title: 'Acum, datele dvs.', show: forOther, intro: 'Ale celui care cere cardul pentru persoana cu dizabilitate.',
      sections: [
        { fields: [
          ...only(forOther, [{ key: 'representative_name', label: 'Numele și prenumele dvs.', req: true, auto: 'name' }]),
          ...contact('representative', forOther),
        ] },
        { title: 'Actul care arată că o reprezentați', fields: only(forOther, [
          { key: 'act', label: 'Ce act aveți?', req: true, hint: 'Scrieți și numărul, dacă are. Ex.: Certificat de naștere nr. 123456',
            suggest: ['Certificat de naștere', 'Certificat de căsătorie', 'Hotărâre judecătorească', 'Contract de muncă ca asistent personal'] },
          { key: 'actValidity', label: 'Până când este valabil?', hint: 'Ex.: permanent sau 31.12.2027' },
        ]) },
      ],
    },
    {
      group: 'Datele dvs.', title: 'Unde locuiți dvs.?', show: forOther, intro: 'Adresa din buletinul dvs.',
      sections: [{ fields: [
        { key: 'representative_sameAddress', type: 'choice', label: 'Aveți aceeași adresă ca persoana cu dizabilitate?', req: true, show: forOther, options: [opt('yes', 'Da'), opt('no', 'Nu')] },
        ...address('representative', and(forOther, (d) => d.representative_sameAddress === 'no')),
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
          written('paper_name', 'person_name', (d) => answerOf(d, person, 'name')),
          written('paper_cnp', 'person_cnp', (d) => answerOf(d, person, 'cnp')),
          ...homeOnPaper('person', person, { city: 11, county: 8, street: 10, number: 3, building: 4 }),
          written('paper_phone', 'person_phone', (d) => answerOf(d, person, 'phone'), { check: 'phone' }),
          written('paper_email', 'person_email', (d) => answerOf(d, person, 'email'), { check: 'email' }),
          written('paper_certificate', 'certificate', certificate),
          written('paper_representative_name', 'representative_name', (d) => answerOf(d, representative, 'name')),
          ...homeOnPaper('representative', representativeHome, { city: 7, county: 8, street: 9, number: 4, building: 4 }),
          written('paper_representative_phone', 'representative_phone', (d) => answerOf(d, representative, 'phone'), { check: 'phone' }),
          written('paper_representative_email', 'representative_email', (d) => answerOf(d, representative, 'email'), { check: 'email' }),
          written('paper_act', 'representative_act', (d) => { const text = act(d); return text && text.length > ACT_ROOM ? '*' : text; }),
          written('paper_act_note', 'representative_act_note', (d) => { const text = act(d); return text && text.length > ACT_ROOM ? `* actul: ${text}` : undefined; }),
        ] },
      ],
    },
  ],
  after: (d) => [
    'Tipăriți cererea și semnați-o.',
    'Depuneți-o la Serviciul Administrare Parcări din Primăria Iași, împreună cu actele de mai jos.',
    `Luați la dvs. originalele: actul de identitate și certificatul de încadrare în grad de handicap${forOther(d) ? ', plus buletinul dvs. și actul de reprezentare' : ''}. Dacă trimiteți cererea electronic, le arătați când ridicați cardul.`,
  ],
  attachments: (d) => [
    'O fotografie 3/4 cm, tip buletin, a persoanei cu dizabilitate',
    'Copie după certificatul de încadrare în grad de handicap',
    forOther(d) ? 'Copie după actul de identitate al persoanei cu dizabilitate sau, pentru un copil, după certificatul de naștere' : 'Copie după actul de identitate',
  ],
};

export default form;

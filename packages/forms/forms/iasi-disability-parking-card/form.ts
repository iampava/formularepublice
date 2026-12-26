// Request for a parking card for a person with a disability, Iași city hall.
// template.pdf was converted with LibreOffice from the office's own .docx ("Cerere eliberare card legitimatie PH 2024"):
// https://www.primaria-iasi.ro/dm_iasi/portal.nsf/pagini/serviciul+administrare+parcari-00014686?Open
// `pdf` names refer to layout.json. The person with the disability is `self` when they apply themselves, `person` when someone
// applies for them (`representative`): separate questions, so that each one can say whose details it wants.

import { COUNTIES, isAlwaysTrue, combineConditions, isInBucharest, showOnlyWhen, createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, Step, When } from '@formulare/engine/types';

const isForSelf: When = (answers) => answers.applyingFor === 'self';
const isForOther: When = (answers) => answers.applyingFor === 'other';

/** Whose answers go in a section of the paper. Undefined: the section stays empty. */
type AnswerSource = (answers: Data) => string | undefined;
const getPersonSource: AnswerSource = (answers) => (isForSelf(answers) ? 'self' : isForOther(answers) ? 'person' : undefined);
const getRepresentativeSource: AnswerSource = (answers) => (isForOther(answers) ? 'representative' : undefined);
const getRepresentativeHomeSource: AnswerSource = (answers) => (isForOther(answers) && answers.representative_sameAddress ? (answers.representative_sameAddress === 'yes' ? 'person' : 'representative') : undefined);

/** How many characters fit on the line for the representation act. */
const ACT_LINE_ROOM = 13;

const form: Form = {
  prepare: [
    'Buletinul persoanei cu dizabilitate sau, pentru un copil, certificatul de naștere',
    'Certificatul de încadrare în grad de handicap',
    'Dacă cereți cardul pentru altcineva: buletinul dvs. și actul care arată că reprezentați persoana',
  ],
  fileName: (answers) => ['cerere-card-parcare', getAnswerOf(answers, getPersonSource, 'name')].filter(Boolean).join('-'),
  defaults: () => ({ ...Object.fromEntries(['self', 'person', 'representative'].flatMap((personKey) => [[`${personKey}_county`, 'Iași'], [`${personKey}_city`, 'Iași']])), signingDate: getTodayDate() }),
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
        ...createAddressQuestions('representative', combineConditions(isForOther, (answers) => answers.representative_sameAddress === 'no')),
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
          createWrittenField('paper_name', 'person_name', (answers) => getAnswerOf(answers, getPersonSource, 'name')),
          createWrittenField('paper_cnp', 'person_cnp', (answers) => getAnswerOf(answers, getPersonSource, 'cnp')),
          ...createHomeFields('person', getPersonSource, { city: 11, county: 8, street: 10, number: 3, building: 4 }),
          createWrittenField('paper_phone', 'person_phone', (answers) => getAnswerOf(answers, getPersonSource, 'phone'), { check: 'phone' }),
          createWrittenField('paper_email', 'person_email', (answers) => getAnswerOf(answers, getPersonSource, 'email'), { check: 'email' }),
          createWrittenField('paper_certificate', 'certificate', getCertificateLine),
          createWrittenField('paper_representative_name', 'representative_name', (answers) => getAnswerOf(answers, getRepresentativeSource, 'name')),
          ...createHomeFields('representative', getRepresentativeHomeSource, { city: 7, county: 8, street: 9, number: 4, building: 4 }),
          createWrittenField('paper_representative_phone', 'representative_phone', (answers) => getAnswerOf(answers, getRepresentativeSource, 'phone'), { check: 'phone' }),
          createWrittenField('paper_representative_email', 'representative_email', (answers) => getAnswerOf(answers, getRepresentativeSource, 'email'), { check: 'email' }),
          createWrittenField('paper_act', 'representative_act', (answers) => { const actLine = getActLine(answers); return actLine && actLine.length > ACT_LINE_ROOM ? '*' : actLine; }),
          createWrittenField('paper_act_note', 'representative_act_note', (answers) => { const actLine = getActLine(answers); return actLine && actLine.length > ACT_LINE_ROOM ? `* actul: ${actLine}` : undefined; }),
        ] },
      ],
    },
  ],
  after: (answers) => [
    'Tipăriți cererea și semnați-o.',
    'Depuneți-o la Serviciul Administrare Parcări din Primăria Iași, împreună cu actele de mai jos.',
    `Luați la dvs. originalele: actul de identitate și certificatul de încadrare în grad de handicap${isForOther(answers) ? ', plus buletinul dvs. și actul de reprezentare' : ''}. Dacă trimiteți cererea electronic, le arătați când ridicați cardul.`,
  ],
  attachments: (answers) => [
    'O fotografie 3/4 cm, tip buletin, a persoanei cu dizabilitate',
    'Copie după certificatul de încadrare în grad de handicap',
    isForOther(answers) ? 'Copie după actul de identitate al persoanei cu dizabilitate sau, pentru un copil, după certificatul de naștere' : 'Copie după actul de identitate',
  ],
};

export default form;

/**
 * An answer that is only written on paper, never asked.
 */
function createWrittenField(
  /** The key of the answer, also used as its label. */
  key: string,
  /** Where it goes on the PDF. */
  pdf: string,
  /** Works out the text from the user's answers. */
  getValue: (answers: Data) => string | undefined,
  /** Other properties of the field, such as a check. */
  extraProperties: Partial<Field> = {},
): Field {
  return { key, label: key, pdf, derive: { when: isAlwaysTrue, get: getValue }, ...extraProperties };
}

// ---- Questions

/**
 * The questions about an address. Only the user's own address may be filled in by the browser.
 */
function createAddressQuestions(
  /** The prefix of the address keys: "self", "person" or "representative". */
  addressKey: string,
  /** When the address is asked. */
  isAsked: When,
): Field[] {
  return showOnlyWhen(isAsked, [
    { key: `${addressKey}_county`, label: 'Județul', w: 3, req: true, suggest: COUNTIES },
    { key: `${addressKey}_city`, label: 'Localitatea', w: 3, req: true, show: (answers) => !isInBucharest(addressKey)({ [`${addressKey}_county`]: answers[`${addressKey}_county`] }) },
    { key: `${addressKey}_sector`, label: 'Sectorul', w: 3, req: true, check: 'sector', numeric: true, show: isInBucharest(addressKey) },
    { key: `${addressKey}_street`, label: 'Strada', w: 4, hint: 'Lăsați gol dacă localitatea nu are străzi.', auto: addressKey === 'person' ? undefined : 'address-line1' },
    { key: `${addressKey}_number`, label: 'Nr.', w: 2 },
    { key: `${addressKey}_building`, label: 'Bloc', w: 2 },
    { key: `${addressKey}_entrance`, label: 'Scara', w: 2 },
    { key: `${addressKey}_floor`, label: 'Etaj', w: 2 },
    { key: `${addressKey}_apartment`, label: 'Apart.', w: 2 },
    { key: `${addressKey}_postcode`, label: 'Cod poștal', w: 4, numeric: true },
  ]);
}

/**
 * The phone and e-mail of a person. Only the user's own may be filled in by the browser.
 */
function createContactFields(
  /** The prefix of the keys: "self", "person" or "representative". */
  personKey: string,
  /** When the questions are asked. */
  isAsked: When,
): Field[] {
  return showOnlyWhen(isAsked, [
    { key: `${personKey}_phone`, label: 'Telefon', w: 3, req: personKey !== 'person', check: 'phone', tel: true, auto: personKey === 'person' ? undefined : 'tel' },
    { key: `${personKey}_email`, label: 'E-mail', w: 3, check: 'email', auto: personKey === 'person' ? undefined : 'email' },
  ]);
}

/**
 * The three screens about the person with the disability: identity, address and certificate.
 */
function createPersonSteps(
  /** "self" when they apply themselves, "person" when someone applies for them. */
  personKey: 'self' | 'person',
  /** The group the screens belong to. */
  stepGroup: string,
  /** The titles of the three screens. */
  stepTitles: [string, string, string],
  /** When the screens are shown. */
  isAsked: When,
): Step[] {
  return [
    {
      group: stepGroup, title: stepTitles[0], show: isAsked,
      sections: [{ fields: [
        ...showOnlyWhen(isAsked, [
          { key: `${personKey}_name`, label: 'Numele și prenumele', req: true, hint: 'Ca în buletin sau în certificatul de naștere', auto: personKey === 'self' ? 'name' : undefined },
          { key: `${personKey}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true },
        ]),
        ...createContactFields(personKey, isAsked),
      ] }],
    },
    { group: stepGroup, title: stepTitles[1], show: isAsked, intro: 'Adresa din buletin.', sections: [{ fields: createAddressQuestions(personKey, isAsked) }] },
    {
      group: stepGroup, title: stepTitles[2], show: isAsked, intro: 'Certificatul de încadrare în grad de handicap.',
      sections: [{ fields: showOnlyWhen(isAsked, [
        { key: `${personKey}_certificateNumber`, label: 'Numărul', w: 3, req: true },
        { key: `${personKey}_certificateSeries`, label: 'Seria', w: 3, hint: 'Dacă are' },
        { key: `${personKey}_certificateDate`, label: 'Data certificatului', type: 'date', w: 3, req: true },
      ]) }],
    },
  ];
}

// ---- Paper

/**
 * Gives one answer of whoever goes in a section of the paper, trimmed.
 */
function getAnswerOf(
  /** The user's answers. */
  answers: Data,
  /** Whose answers go in the section. */
  answerSource: AnswerSource,
  /** The answer, without the person prefix, such as "name". */
  part: string,
) {
  const answerPrefix = answerSource(answers);
  return answerPrefix && String(answers[`${answerPrefix}_${part}`] ?? '').trim();
}

/**
 * Gives one part of the address of whoever goes in a section of the paper. In Bucharest the sector takes the place of the county.
 */
function getPlaceOf(
  /** The user's answers. */
  answers: Data,
  /** Whose address goes in the section. */
  answerSource: AnswerSource,
  /** The part of the address, such as "city". */
  part: string,
) {
  const isBucharest = isInBucharest(answerSource(answers) ?? '')(answers);
  if (isBucharest && part === 'city') return 'București';
  if (isBucharest && part === 'county') return getAnswerOf(answers, answerSource, 'sector') ? `Sector ${getAnswerOf(answers, answerSource, 'sector')}` : '';
  return getAnswerOf(answers, answerSource, part);
}

/**
 * The address lines of a section of the paper. Some dotted lines are only a centimetre long. An answer that would be
 * unreadably small there is written as "*", and in full in the empty space next to the address.
 */
function createHomeFields(
  /** The section of the paper: "person" or "representative". */
  section: string,
  /** Whose address goes in the section. */
  answerSource: AnswerSource,
  /** How many characters fit on each short line. */
  roomByPart: Record<string, number>,
): Field[] {
  const partLabels: Record<string, string> = { city: 'localitatea', county: 'județul', street: 'str.', number: 'nr.', building: 'bl.' };
  const isTooLong = (answers: Data, part: string) => (getPlaceOf(answers, answerSource, part)?.length ?? 0) > (roomByPart[part] ?? Infinity);
  return [
    ...['city', 'county', 'street', 'number', 'building', 'entrance', 'floor', 'apartment', 'postcode'].map((part) =>
      createWrittenField(`paper_${section}_${part}`, `${section}_${part}`, (answers) => (isTooLong(answers, part) ? '*' : getPlaceOf(answers, answerSource, part)))),
    createWrittenField(`paper_${section}_note`, `${section}_address_note`, (answers) => {
      const tooLongParts = Object.keys(partLabels).filter((part) => isTooLong(answers, part));
      return tooLongParts.length ? `* ${tooLongParts.map((part) => `${partLabels[part]} ${getPlaceOf(answers, answerSource, part)}`).join(', ')}` : undefined;
    }),
  ];
}

/**
 * Turns a YYYY-MM-DD date into DD.MM.YYYY, or gives an empty text for anything else.
 */
function formatDate(
  /** The date as the date field stores it. */
  isoDate: unknown,
): string {
  return /^\d{4}-\d\d-\d\d$/.test(String(isoDate)) ? String(isoDate).split('-').reverse().join('.') : '';
}

/**
 * Gives the certificate line in the order the paper asks for: number/series/date.
 */
function getCertificateLine(
  /** The user's answers. */
  answers: Data,
): string | undefined {
  const certificateParts = [getAnswerOf(answers, getPersonSource, 'certificateNumber'), getAnswerOf(answers, getPersonSource, 'certificateSeries'), formatDate(getAnswerOf(answers, getPersonSource, 'certificateDate'))];
  return certificateParts.some(Boolean) ? certificateParts.map((certificatePart) => certificatePart || '-').join(' / ') : undefined;
}

/**
 * Gives the line about the act that shows the user represents the person, with how long it is valid.
 */
function getActLine(
  /** The user's answers. */
  answers: Data,
): string | undefined {
  return isForOther(answers) && answers.act
    ? [answers.act, answers.actValidity && `valabil: ${answers.actValidity}`].filter(Boolean).join(', ') : undefined;
}

/**
 * Gives today's date as YYYY-MM-DD.
 */
function getTodayDate(): string {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((datePart) => String(datePart).padStart(2, '0')).join('-');
}

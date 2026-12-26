// Request for a free residential parking space for a person with a disability, Iași city hall.
// template.pdf was converted with LibreOffice from the office's own .doc ("Cerere loc parcare PH"):
// https://www.primaria-iasi.ro/dm_iasi/portal.nsf/pagini/serviciul+administrare+parcari-00014686?Open
// `pdf` names refer to layout.json. The first part of the paper is about whoever signs: the person with the disability or a relative.
// The paper has two "a / b" choices to mark by hand. The words that do not apply are crossed out: a tick would have to sit
// on top of the text and could be read as crossing out the right word, and the template already underlines both of the first two.

import { isAlwaysTrue, createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, When } from '@formulare/engine/types';

const isForSelf: When = (answers) => answers.relation === 'self';
const isForOther: When = (answers) => Boolean(answers.relation) && !isForSelf(answers);
const isUnlisted: When = (answers) => answers.relation === 'other';
const RELATIVE_CAR_OWNERS = ['spouse', 'family'];

const form: Form = {
  prepare: [
    'Buletinul dvs.',
    'Certificatul de încadrare în grad de handicap',
    'Actele mașinii folosite pentru persoana cu dizabilitate',
  ],
  fileName: (answers) => ['cerere-loc-parcare', answers.lastName, answers.firstName].filter(Boolean).join('-'),
  defaults: () => ({ signingDate: getTodayDate() }),
  unused: ['separator_line', 'signature'],
  steps: [
    {
      group: 'Pentru cine', title: 'Pentru cine cereți locul de parcare?',
      intro: 'Persoana cu dizabilitate trebuie să aibă domiciliul la mai puțin de 30 m de parcare.',
      sections: [
        { fields: [
          { key: 'relation', type: 'choice', label: 'Cer locul pentru', req: true, options: [
            createOption('self', 'Mine'), createOption('son', 'Fiul meu'), createOption('daughter', 'Fiica mea'), createOption('wife', 'Soția mea'), createOption('husband', 'Soțul meu'), createOption('other', 'Altcineva')] },
          { key: 'otherRelation', label: 'Ce vă este această persoană?', req: true, show: isUnlisted, hint: 'Pe scurt. Ex.: mama, tatăl, persoană reprezentată legal',
            suggest: ['Mama', 'Tatăl', 'Sora', 'Fratele', 'Persoană reprezentată legal', 'Minor în asistență maternală'] },
          { key: 'personName', label: 'Numele și prenumele persoanei cu dizabilitate', req: true, show: isForOther },
        ] },
        { fields: [
          { key: 'validity', type: 'choice', label: 'Ce valabilitate are certificatul de încadrare în grad de handicap?', req: true, show: (answers) => Boolean(answers.relation), options: [
            createOption('permanent', 'Permanent', undefined, 'Nu are termen de revizuire.'), createOption('reviewable', 'Revizuibil', undefined, 'Are un termen la care trebuie revizuit.')] },
          createStrikeField('strike_reviewable', 'validity', 'reviewable', 7),
          createStrikeField('strike_permanent', 'validity', 'permanent', 8),
          createStrikeField('strike_son', 'relation', 'son', 2),
          createStrikeField('strike_daughter', 'relation', 'daughter', 3),
          createStrikeField('strike_wife', 'relation', 'wife', 3),
          createStrikeField('strike_husband', 'relation', 'husband', 3),
          createWrittenField('paper_person', 'person_name', (answers) => (isForSelf(answers) ? 'mine' : isForOther(answers) ? [isUnlisted(answers) && answers.otherRelation, answers.personName].filter(Boolean).join(', ') : undefined)),
        ] },
      ],
    },
    {
      group: 'Datele dvs.', title: 'Datele din buletinul dvs.',
      sections: [{ fields: [
        { key: 'ownDetailsNote', type: 'note', show: isForOther, label: 'Aici scrieți datele dvs., nu ale persoanei pentru care cereți locul.' },
        { key: 'lastName', label: 'Nume', w: 3, req: true, pdf: 'applicant_last_name', auto: 'family-name' },
        { key: 'firstName', label: 'Prenume', w: 3, req: true, pdf: 'applicant_first_name', auto: 'given-name' },
        { key: 'cnp', label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: 'applicant_cnp' },
        { key: 'idSeries', label: 'Seria', w: 2, req: true, pdf: 'applicant_id_series', hint: 'Ex.: MZ' },
        { key: 'idNumber', label: 'Numărul', w: 4, req: true, pdf: 'applicant_id_number', hint: 'Ex.: 123456' },
        { key: 'idIssuer', label: 'Emis de', w: 3, req: true, pdf: 'applicant_id_issuer', hint: 'Ex.: SPCLEP Iași' },
        { key: 'idDate', label: 'Data emiterii', type: 'date', long: true, w: 3, req: true, pdf: 'applicant_id_date', hint: 'Pe buletin: prima dată de la „Valabilitate”' },
      ] }],
    },
    {
      group: 'Datele dvs.', title: 'Unde locuiți în Iași?', intro: 'Adresa din buletinul dvs. Pe formular scrie deja „domiciliat în Municipiul Iași”.',
      sections: [
        { fields: [
          { key: 'street', label: 'Strada', w: 4, req: true, pdf: 'applicant_street', auto: 'address-line1' },
          { key: 'number', label: 'Nr.', w: 2, pdf: 'applicant_number' },
          { key: 'building', label: 'Bloc', w: 2, pdf: 'applicant_building' },
          { key: 'entrance', label: 'Scara', w: 2, pdf: 'applicant_entrance' },
          { key: 'floor', label: 'Etaj', w: 2, pdf: 'applicant_floor' },
          { key: 'apartment', label: 'Apart.', w: 2, pdf: 'applicant_apartment' },
        ] },
        { fields: [{ key: 'phone', label: 'Telefonul dvs.', w: 4, req: true, check: 'phone', tel: true, pdf: 'phone', auto: 'tel' }] },
      ],
    },
    {
      group: 'Mașina', title: 'A cui este mașina?', intro: 'Nu se scrie în cerere. Vă ajută să aflați ce acte trebuie să puneți la dosar.',
      sections: [{ fields: [
        { key: 'car', type: 'choice', label: 'Proprietarul mașinii este', req: true, options: [
          createOption('person', 'Persoana cu dizabilitate'),
          createOption('spouse', 'Soțul sau soția persoanei cu dizabilitate'),
          createOption('family', 'Părintele, copilul, fratele sau sora persoanei cu dizabilitate'),
          createOption('unknown', 'Altcineva sau nu știu încă')] },
        { key: 'carSameAddress', type: 'choice', label: 'Puteți dovedi că proprietarul mașinii locuiește la aceeași adresă cu persoana cu dizabilitate sau cu reprezentantul ei legal?', req: true,
          show: (answers) => RELATIVE_CAR_OWNERS.includes(answers.car), options: [createOption('yes', 'Da'), createOption('no', 'Nu')] },
      ] }],
    },
    {
      group: 'Gata', title: 'Descărcați cererea', final: true,
      sections: [{ title: 'Ultimul detaliu', fields: [
        { key: 'signingDate', label: 'Data semnării', type: 'date', long: true, w: 3, req: true, pdf: 'signing_date' },
      ] }],
    },
  ],
  after: () => [
    'Tipăriți cererea și semnați-o. Cuvintele tăiate cu o linie sunt cele care nu vi se potrivesc.',
    'Depuneți-o la Serviciul Administrare Parcări din Primăria Iași, împreună cu actele de mai jos.',
  ],
  attachments: (answers) => [
    isForSelf(answers) ? 'Buletinul dvs.' : 'Buletinul persoanei cu dizabilitate sau, pentru un copil, certificatul de naștere',
    ...(isForSelf(answers) ? [] : ['Buletinul reprezentantului legal sau al asistentului maternal și documentul care arată această calitate']),
    'Certificatul de încadrare în grad de handicap, valabil',
    '2 fotografii color recente, tip buletin, ale persoanei cu dizabilitate',
    'Contractul de proprietate sau actul pe baza căruia dețineți locuința',
    ...getCarPapers(answers),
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
): Field {
  return { key, label: key, pdf, derive: { when: isAlwaysTrue, get: getValue } };
}

/**
 * Crosses out a printed word once its question is answered with something else. Long dashes join into one line.
 */
function createStrikeField(
  /** Where the printed word is on the PDF. */
  pdf: string,
  /** The key of the question the word answers. */
  questionKey: string,
  /** The answer that keeps the word. */
  keptValue: string,
  /** How many dashes cover the word. */
  dashCount: number,
): Field {
  return createWrittenField(pdf, pdf, (answers) => (answers[questionKey] && answers[questionKey] !== keptValue ? '—'.repeat(dashCount) : undefined));
}

/**
 * Gives today's date as YYYY-MM-DD.
 */
function getTodayDate(): string {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((datePart) => String(datePart).padStart(2, '0')).join('-');
}

/**
 * Lists the papers about the car, which depend on whose it is. When that is unknown, the conditions are spelled out as on the form.
 */
function getCarPapers(
  /** The user's answers. */
  answers: Data,
): string[] {
  const carOwner = answers.car as string | undefined;
  const isCarOwnerKnown = carOwner && carOwner !== 'unknown';
  return [
    'Copii după certificatul de înmatriculare, ITP și RCA. Mașina trebuie să aibă sub 3,5 tone și sub 5,2 m lungime',
    'Cartea de identitate a mașinii',
    ...(carOwner === 'person' ? [] : ['Buletinul proprietarului mașinii']),
    'Declarație la notar că mașina este folosită și pentru persoana cu dizabilitate',
    ...(carOwner === 'spouse' ? ['Certificatul de căsătorie'] : []),
    ...(carOwner === 'family' ? ['Certificatul de naștere care arată rudenia cu proprietarul mașinii'] : []),
    ...(isCarOwnerKnown ? [] : ['Certificatul de căsătorie, dacă mașina este a soțului sau a soției persoanei cu dizabilitate',
      'Certificatul de naștere, dacă mașina este a unui părinte, copil, frate sau a unei surori']),
    ...(carOwner && RELATIVE_CAR_OWNERS.includes(carOwner) && answers.carSameAddress === 'yes' || carOwner === 'person' ? []
      : carOwner && RELATIVE_CAR_OWNERS.includes(carOwner) && answers.carSameAddress === 'no' ? ['Contract de comodat autentificat pentru folosirea mașinii']
        : ['Contract de comodat autentificat pentru folosirea mașinii, dacă nu puteți dovedi că locuiți la aceeași adresă cu proprietarul ei, rudă a persoanei cu dizabilitate']),
  ];
}

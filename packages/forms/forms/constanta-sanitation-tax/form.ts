// Constanța: declaration of how many people live at an address, for the local waste collection tax.
// Source: https://www.spit-ct.ro/documente-declarare-persoane-fizice/ (Declaratie-de-impunere-taxa-de-salubrizare_2026.pdf),
// which also lists the papers to bring. Only section A (households) is filled in; section B is for businesses and stays blank.

import { createAddressFields, isAlwaysTrue, mirrorFieldsFrom, showOnlyWhen, createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, When } from '@formulare/engine/types';

const PRINTED_TABLE_ROWS = 4;

const isRepresented: When = (answers) => Boolean(answers.represented);
const isLivingElsewhere: When = (answers) => answers.sameAddress === 'no';
const isInhabited: When = (answers) => Boolean(answers.count) && answers.count !== '0';

const CAPACITIES: Record<string, string> = { owner: 'Proprietar', coowner: 'Coproprietar', tenant: 'Chiriaș' };

const ADDRESS_PARTS = ['street', 'number', 'building', 'entrance', 'floor', 'apartment'] as const;

const form: Form = {
  prepare: ['Buletinul', 'Numele și CNP-ul fiecărei persoane care locuiește acolo, inclusiv ale copiilor'],
  fileName: (answers) => `taxa-salubrizare-${answers.name || 'declaratie'}`,
  defaults: () => ({}),
  unused: [
    'declarant_company_id', // tax number, for companies
    'signature', // by hand
  ],
  steps: [
    {
      group: 'Locuința', title: 'Pentru ce locuință declarați?',
      intro: 'Doar locuințe din municipiul Constanța. Dacă aveți mai multe, completați câte o declarație pentru fiecare.',
      sections: [
        { fields: [
          ...createAddressQuestions('property'),
          { key: 'sameAddress', type: 'choice', label: 'Aceasta este și adresa din buletinul dvs.?', req: true, options: [createOption('yes', 'Da'), createOption('no', 'Nu')] },
        ] },
        { title: 'Adresa din buletin', fields: [
          { key: 'domicile_city', label: 'Localitatea', req: true, pdf: 'domicile_city', show: isLivingElsewhere, hint: 'Dacă nu este în județul Constanța, scrieți și județul.',
            derive: { when: (answers) => !isLivingElsewhere(answers), get: (answers) => (answers.sameAddress === 'yes' ? 'Constanța' : undefined) } },
          ...showOnlyWhen(isLivingElsewhere, mirrorFieldsFrom((answers) => answers.sameAddress === 'yes', 'property', /^domicile/, createAddressQuestions('domicile', true)))
            .map((field): Field => (field.key === 'domicile_street' ? { ...field, req: false, hint: 'Lăsați gol dacă localitatea nu are străzi.' } : field)),
        ] },
      ],
    },
    {
      group: 'Datele dvs.', title: 'Cine sunteți?',
      sections: [
        { fields: [
          { key: 'name', label: 'Numele și prenumele', req: true, pdf: 'declarant_name', auto: 'name', hint: 'Ca în buletin' },
          { key: 'cnp', label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: 'declarant_cnp' },
          { key: 'phone', label: 'Telefon', w: 3, check: 'phone', tel: true, auto: 'tel', pdf: 'phone' },
          { key: 'email', label: 'E-mail', w: 3, check: 'email', auto: 'email', pdf: 'email' },
          { key: 'capacity', type: 'choice', label: 'Ce sunteți pentru această locuință?', req: true, options: [
            createOption('owner', 'Proprietar'), createOption('coowner', 'Coproprietar'), createOption('tenant', 'Chiriaș'), createOption('other', 'Altceva')] },
          { key: 'capacityOther', label: 'Ce anume?', req: true, show: (answers) => answers.capacity === 'other', hint: 'Ex.: uzufructuar, moștenitor' },
          createWrittenField('capacityLine', 'În calitate de', 'capacity', getCapacity),
        ] },
        { fields: [
          { key: 'represented', type: 'check', label: 'Completez pentru altcineva, ca împuternicit', hint: 'Scrieți peste tot datele persoanei pentru care completați. De la dvs. avem nevoie doar de nume.' },
          { key: 'representativeName', label: 'Numele și prenumele împuternicitului', req: true, show: isRepresented, pdf: 'representative_name' },
        ] },
      ],
    },
    {
      group: 'Datele dvs.', title: 'Ce scrie pe buletin?',
      sections: [{ fields: [
        { key: 'idSeries', label: 'Seria', w: 2, req: true, pdf: 'id_series', hint: 'Ex.: KZ' },
        { key: 'idNumber', label: 'Numărul', w: 4, req: true, pdf: 'id_number', hint: 'Ex.: 123456' },
        { key: 'idIssuedBy', label: 'Emis de', w: 3, req: true, pdf: 'id_issued_by', hint: 'Ex.: SPCLEP Constanța' },
        { key: 'idIssuedOn', label: 'Data emiterii', type: 'date', long: true, w: 3, req: true, pdf: 'id_issued_on', hint: 'Prima dată de la „Valabilitate”' },
      ] }],
    },
    {
      group: 'Persoanele', title: 'Câte persoane locuiesc acolo?',
      sections: [{ fields: [
        { key: 'count', type: 'choice', label: 'Câte sunt în total?', req: true, hint: 'Cu tot cu dvs., dacă locuiți acolo, și cu tot cu copiii.',
          options: [...['1', '2', '3', '4'].map((countOption) => createOption(countOption, countOption)), createOption('more', 'Mai multe'), createOption('0', 'Niciuna')] },
        { key: 'exactCount', label: 'Câte?', w: 3, req: true, check: 'amount', numeric: true, show: (answers) => answers.count === 'more' },
        createWrittenField('countLine', 'Declar ... persoane', 'person_count', (answers) => (answers.count === 'more' ? answers.exactCount : answers.count)),
        { key: 'livesThere', type: 'choice', label: 'Locuiți și dvs. acolo?', req: true, show: isInhabited, options: [createOption('yes', 'Da'), createOption('no', 'Nu')] },
        { key: 'since', label: 'De la ce dată este valabil acest număr?', type: 'date', long: true, req: true, pdf: 'since', hint: 'De exemplu, data mutării sau ziua în care s-a schimbat numărul de persoane.' },
      ] }],
    },
    {
      group: 'Persoanele', title: 'Cine mai locuiește acolo?', show: (answers) => countOtherPeople(answers) > 0,
      sections: [
        { fields: [{ key: 'tableIsFull', type: 'note', label: 'Tabelul de pe formular are loc doar pentru 4 persoane. Completați aici cât încape, iar pe celelalte le adăugați pe o foaie separată.', show: (answers) => answers.count === 'more' }] },
        ...[1, 2, 3, 4].map((personNumber) => ({ fields: createOtherPersonFields(personNumber) })),
        { fields: [1, 2, 3, 4].flatMap(createTableRowFields) },
      ],
    },
    {
      group: 'Gata', title: 'Descărcați declarația', final: true,
      sections: [{ title: 'Ultimul detaliu', fields: [
        { key: 'signingToday', type: 'quick', label: 'Semnez astăzi', set: () => ({ signingDate: getTodayDate() }) },
        { key: 'signingDate', label: 'Data semnării', type: 'date', long: true, req: true, pdf: 'signing_date' },
        createWrittenField('signerName', 'Numele semnatarului', 'signer_name', (answers) => (isRepresented(answers) ? answers.representativeName : answers.name)),
      ] }],
    },
  ],
  after: (answers) => [
    'Tipăriți declarația și semnați-o jos, în stânga.',
    ...(answers.count === 'more' ? ['Scrieți pe o foaie separată numele, CNP-ul și legătura cu proprietarul pentru persoanele care nu au încăput în tabel.'] : []),
    'Depuneți-o la Serviciul Public de Impozite și Taxe (SPIT) Constanța, împreună cu documentele de mai jos.',
    'Lăsați goală partea B. Este pentru firme.',
  ],
  attachments: (answers) => [
    'Cărțile de identitate',
    'Certificatele de naștere, unde este cazul',
    ...(isRepresented(answers) ? ['Împuternicirea și cartea de identitate a împuternicitului'] : []),
    'Dacă declarați mai puține persoane decât înainte: o dovadă, de exemplu adeverința asociației de proprietari cu persoanele care locuiesc efectiv acolo, contractul de închiriere înregistrat, dovada că taxa se plătește în altă localitate sau certificatul de deces',
    'Pentru documentele într-o limbă străină: traducerea certificată în română',
  ],
};

export default form;

/**
 * An answer that is only written on paper, never asked.
 */
function createWrittenField(
  /** The key of the answer. */
  key: string,
  /** What the answer is, for the summary. */
  label: string,
  /** Where it goes on the PDF. */
  pdf: string,
  /** Works out the text from the user's answers. */
  getValue: (answers: Data) => string | undefined,
): Field {
  return { key, label, pdf, derive: { when: isAlwaysTrue, get: getValue } };
}

/**
 * Gives what the user is for the home, as written after "În calitate de".
 */
function getCapacity(
  /** The user's answers. */
  answers: Data,
): string | undefined {
  return CAPACITIES[answers.capacity] ?? (answers.capacity === 'other' ? answers.capacityOther : undefined);
}

/**
 * Counts the people in the table besides the taxpayer. Unknown, so 0, until both questions are answered.
 */
function countOtherPeople(
  /** The user's answers. */
  answers: Data,
): number {
  return isInhabited(answers) && answers.livesThere
    ? (answers.count === 'more' ? PRINTED_TABLE_ROWS : Number(answers.count)) - (answers.livesThere === 'yes' ? 1 : 0)
    : 0;
}

/**
 * Gives what goes in a row of the table. The taxpayer comes first, if they live there.
 */
function getTableRowPerson(
  /** The user's answers. */
  answers: Data,
  /** The row of the printed table, from 1. */
  rowNumber: number,
): { name?: string; cnp?: string; relation?: string } | undefined {
  const isTaxpayerInTable = isInhabited(answers) && answers.livesThere === 'yes';
  if (isTaxpayerInTable && rowNumber === 1) return { name: answers.name, cnp: answers.cnp, relation: getCapacity(answers) };
  const personNumber = isTaxpayerInTable ? rowNumber - 1 : rowNumber;
  return personNumber <= countOtherPeople(answers)
    ? { name: answers[`person${personNumber}_name`], cnp: answers[`person${personNumber}_cnp`], relation: answers[`person${personNumber}_relation`] }
    : undefined;
}

/**
 * The written-only fields of one row of the printed table.
 */
function createTableRowFields(
  /** The row of the printed table, from 1. */
  rowNumber: number,
): Field[] {
  return [
    createWrittenField(`row${rowNumber}_index`, 'Nr. crt.', `person${rowNumber}_index`, (answers) => (getTableRowPerson(answers, rowNumber)?.name ? String(rowNumber) : undefined)),
    createWrittenField(`row${rowNumber}_name`, 'Nume și prenume', `person${rowNumber}_name`, (answers) => getTableRowPerson(answers, rowNumber)?.name),
    createWrittenField(`row${rowNumber}_cnp`, 'CNP', `person${rowNumber}_cnp`, (answers) => getTableRowPerson(answers, rowNumber)?.cnp),
    createWrittenField(`row${rowNumber}_relation`, 'Calitatea față de proprietar', `person${rowNumber}_relation`, (answers) => getTableRowPerson(answers, rowNumber)?.relation),
  ];
}

/**
 * The questions about one of the other people who live there.
 */
function createOtherPersonFields(
  /** Which of the other people, from 1. */
  personNumber: number,
): Field[] {
  return showOnlyWhen((answers) => personNumber <= countOtherPeople(answers), [
    { key: `person${personNumber}_heading`, type: 'heading', label: `Persoana ${personNumber}`, show: (answers) => countOtherPeople(answers) > 1 },
    { key: `person${personNumber}_name`, label: 'Numele și prenumele', req: true },
    { key: `person${personNumber}_cnp`, label: 'CNP', w: 3, req: true, check: 'cnp', numeric: true },
    { key: `person${personNumber}_relation`, label: 'Ce este pentru proprietar?', w: 3, req: true, hint: 'Ex.: soție, fiu, chiriaș',
      suggest: ['Soț', 'Soție', 'Fiu', 'Fiică', 'Mamă', 'Tată', 'Rudă', 'Chiriaș', 'Coproprietar', 'Proprietar'] },
  ]);
}

/**
 * The address questions from street to apartment, in the order of the paper.
 */
function createAddressQuestions(
  /** The prefix of the address keys, which is also the prefix of the PDF names. */
  addressKey: string,
  /** Whether it is the user's own address, so the browser may fill it in. */
  autofill = false,
): Field[] {
  const getAddressKey = (part: string) => `${addressKey}_${part}`;
  const addressFields: Field[] = [
    ...createAddressFields(addressKey, Object.fromEntries(ADDRESS_PARTS.filter((part) => part !== 'floor').map((part) => [part, getAddressKey(part)])), autofill),
    { key: getAddressKey('floor'), label: 'Etaj', w: 2, pdf: getAddressKey('floor') },
  ];
  return ADDRESS_PARTS.map((part) => addressFields.find((field) => field.key === getAddressKey(part))!);
}

/**
 * Gives today's date as YYYY-MM-DD.
 */
function getTodayDate(): string {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((datePart) => String(datePart).padStart(2, '0')).join('-');
}

// What the two housing requests of Iași City Hall share (this folder and iasi-youth-housing): the same two rows of
// personal details, and a list of papers where the applicant writes DA or NU after each one.

import { createAddressFields, isAlwaysTrue, hasChosen, showOnlyWhen, createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, Option, Step, When } from '@formulare/engine/types';

export type Person = 'applicant' | 'spouse';
export const isMarried: When = (answers) => answers.married === 'yes';

// ---- People

const ADDRESS_PARTS = ['county', 'city', 'street', 'number', 'building', 'entrance', 'floor', 'apartment'];
const ROW_PARTS = ['name', 'cnp', 'idSeries', 'idNumber', ...ADDRESS_PARTS, 'phone'];

/** The screens about the applicant and, if married, the spouse: identity, address and contact. */
export const applicantAndSpouseSteps: Step[] = [
  { group: 'Despre dvs.', title: 'Cine cere locuința?', intro: 'Datele dvs., exact ca în buletin.', sections: [{ fields: createIdentityFields('applicant') }] },
  { group: 'Despre dvs.', title: 'Ce adresă aveți în buletin?', sections: [{ fields: createAddressQuestions('applicant') }] },
  {
    group: 'Despre dvs.', title: 'Cum vă poate contacta primăria?',
    sections: [{ fields: [createPhoneField('applicant'), { key: 'email', label: 'E-mail', check: 'email', auto: 'email', pdf: 'email' }] }],
  },
  {
    group: 'Soțul sau soția', title: 'Aveți soț sau soție?',
    sections: [
      { fields: [{ key: 'married', type: 'choice', label: 'Sunteți căsătorit(ă)?', req: true, options: [createOption('no', 'Nu'), createOption('yes', 'Da', undefined, 'Cererea are loc și pentru datele soțului sau ale soției.')] }] },
      { title: 'Datele soțului sau ale soției', fields: showOnlyWhen(isMarried, [
        ...createIdentityFields('spouse'), createPhoneField('spouse'),
        { key: 'spouse_sameAddress', type: 'check', label: 'Are în buletin aceeași adresă ca mine' }]) },
      { title: 'Adresa din buletinul soțului sau al soției', fields: showOnlyWhen((answers) => isMarried(answers) && !answers.spouse_sameAddress, createAddressQuestions('spouse')) },
    ],
  },
];

/**
 * Writes one person's details on a printed row.
 */
export function createPersonRow(
  /** The prefix of the row's names in layout.json, such as "man" or "applicant". */
  rowPrefix: string,
  /** Picks whose details go on the row. */
  getRowPerson: (answers: Data) => Person,
): Field[] {
  return ROW_PARTS.map((part) => createWrittenField(`row_${rowPrefix}_${part}`, part, `${rowPrefix}_${part}`,
    (answers) => getRowDetail(answers, getRowPerson(answers), part), part === 'phone' ? 'phone' : undefined));
}

// ---- Papers

export interface Paper {
  /** Its place in layout.json is `paper_<key>`. */
  key: string;
  label: string;
  hint?: string;
  /** The full text for the list of papers to attach. */
  attach: string;
  /** Who needs it. Default: everyone. */
  show?: When;
  /** The paper says "where applicable" and we don't ask, so the list says so too. */
  ifApplicable?: boolean;
}

/**
 * One checklist; the paper gets DA or NU after every document, but only once the checklist is answered.
 */
export function createPapersStep(
  /** The papers the request lists. */
  papers: Paper[],
): Step {
  const paperOptions: Option[] = papers.map(({ key, label, hint, show }) => ({ value: key, label, hint, show }));
  const isPaperNeeded = (paper: Paper, answers: Data) => !paper.show || paper.show(answers);
  const isChecklistAnswered = (answers: Data) => hasChosen(answers, 'papers', 'none') || papers.some((paper) => isPaperNeeded(paper, answers) && hasChosen(answers, 'papers', paper.key));
  return {
    group: 'Actele', title: 'Ce acte depuneți cu cererea?',
    intro: 'Pe cerere apare „DA” la actele bifate și „NU” la celelalte.',
    sections: [{ fields: [
      { key: 'papers', type: 'multi', label: 'Bifați actele pe care le aveți', req: true, options: [...paperOptions, { ...createOption('none', 'Nu am încă niciunul'), exclusive: true }] },
      ...papers.map((paper) => createWrittenField(`paper_${paper.key}`, paper.label, `paper_${paper.key}`,
        (answers) => (isChecklistAnswered(answers) ? (isPaperNeeded(paper, answers) && hasChosen(answers, 'papers', paper.key) ? 'DA' : 'NU') : undefined))),
    ] }],
  };
}

/**
 * Lists the papers to attach. Those the paper only asks "where applicable", and which the user did not tick, say so.
 */
export function getPapersToAttach(
  /** The papers the request lists. */
  papers: Paper[],
  /** The user's answers. */
  answers: Data,
): string[] {
  return papers.filter((paper) => !paper.show || paper.show(answers))
    .map((paper) => (paper.ifApplicable && !hasChosen(answers, 'papers', paper.key) ? `Dacă este cazul: ${paper.attach[0].toLowerCase()}${paper.attach.slice(1)}` : paper.attach));
}

// ---- The end

export const createDefaults: Form['defaults'] = () => ({ spouse_sameAddress: true, signedOn: getTodayDate() });

/**
 * The last screen: the signing date, plus the rows that are only written on paper.
 */
export function createFinalStep(
  /** The written-only fields of the printed rows. */
  rowFields: Field[],
): Step {
  return {
    group: 'Gata', title: 'Descărcați cererea', final: true,
    sections: [{ title: 'Ultimul detaliu', fields: [
      { key: 'signedOn', type: 'date', label: 'Data semnării', req: true },
      // Eight printed positions: DDMMYYYY.
      createWrittenField('signingDate', 'Data', 'signingDate', (answers) => (/^\d{4}-\d\d-\d\d$/.test(answers.signedOn ?? '') ? answers.signedOn.split('-').reverse().join('') : undefined)),
      ...rowFields,
    ] }],
  };
}

/**
 * Tells who signs the request and where.
 */
export function getSigningInstructions(
  /** The user's answers. */
  answers: Data,
): string[] {
  return [
    isMarried(answers) ? 'Tipăriți cererea. O semnați amândoi, dvs. și soțul sau soția, în josul paginii.' : 'Tipăriți cererea și semnați-o în josul paginii.',
    'Lăsați liber numărul de înregistrare de sus. Îl completează primăria (Direcția Fond Locativ).',
  ];
}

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
  /** How the text is checked, if at all. */
  check?: Field['check'],
): Field {
  return { key, label, pdf, check, derive: { when: isAlwaysTrue, get: getValue } };
}

/**
 * A condition that holds when the person's county is Bucharest.
 */
function isLivingInBucharest(
  /** Whose address to look at. */
  person: Person,
): When {
  return (answers) => /^bucure/i.test(String(answers[`${person}_county`] ?? '').trim());
}

/**
 * The name, CNP and identity card of a person.
 */
function createIdentityFields(
  /** Whose details they are. */
  person: Person,
): Field[] {
  return [
    { key: `${person}_name`, label: 'Numele și prenumele', req: true, auto: person === 'applicant' ? 'name' : undefined, hint: 'Ca în buletin' },
    { key: `${person}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true },
    { key: `${person}_idSeries`, label: 'Seria buletinului', w: 3, req: true, hint: 'Ex.: MZ' },
    { key: `${person}_idNumber`, label: 'Numărul buletinului', w: 3, req: true, hint: 'Ex.: 123456' },
  ];
}

/**
 * The phone of a person. Only the applicant's may be filled in by the browser.
 */
function createPhoneField(
  /** Whose phone it is. */
  person: Person,
): Field {
  return { key: `${person}_phone`, label: 'Telefon', check: 'phone', tel: true, auto: person === 'applicant' ? 'tel' : undefined };
}

/**
 * The shared address, plus the floor. The paper has no place for the sector, so it is written as the city.
 */
function createAddressQuestions(
  /** Whose address it is. */
  person: Person,
): Field[] {
  const pdfByPart = Object.fromEntries(['county', 'city', 'sector', 'street', 'number', 'building', 'entrance', 'apartment'].map((part) => [part, 'asked']));
  const addressFields = createAddressFields(person, pdfByPart, person === 'applicant').map((createdField): Field => {
    const field = { ...createdField, pdf: undefined };
    if (createdField.key === `${person}_city`) return { ...field, show: (answers) => !isLivingInBucharest(person)(answers) };
    if (createdField.key === `${person}_sector`) return { ...field, show: isLivingInBucharest(person) };
    if (createdField.key === `${person}_street`) return { ...field, req: false, hint: 'Lăsați gol dacă localitatea nu are străzi.' };
    return { ...field, w: ['number', 'building', 'entrance', 'apartment'].some((part) => createdField.key.endsWith(part)) ? 2 : field.w };
  });
  const apartmentField = addressFields.pop()!;
  return [...addressFields, { key: `${person}_floor`, label: 'Etaj', w: 2 }, apartmentField];
}

/**
 * Gives one detail of a person for their printed row. A spouse at the same address gets the applicant's address;
 * in Bucharest the sector is written as the city.
 */
function getRowDetail(
  /** The user's answers. */
  answers: Data,
  /** Whose detail it is. */
  person: Person,
  /** The detail, such as "name" or "city". */
  part: string,
): string | undefined {
  if (person === 'spouse' && !isMarried(answers)) return undefined;
  const sourcePerson = person === 'spouse' && answers.spouse_sameAddress && ADDRESS_PARTS.includes(part) ? 'applicant' : person;
  if (part === 'city' && isLivingInBucharest(sourcePerson)(answers)) return answers[`${sourcePerson}_sector`] ? `Sector ${answers[`${sourcePerson}_sector`]}` : undefined;
  return answers[`${sourcePerson}_${part}`];
}

/**
 * Gives today's date as YYYY-MM-DD.
 */
function getTodayDate(): string {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((datePart) => String(datePart).padStart(2, '0')).join('-');
}

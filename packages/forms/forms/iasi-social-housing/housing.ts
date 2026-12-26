// What the two housing requests of Iași City Hall share (this folder and iasi-youth-housing): the same two rows of
// personal details, and a list of papers where the applicant writes DA or NU after each one.

import { createAddressFields, isAlwaysTrue, has, showOnlyWhen, createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, Option, Step, When } from '@formulare/engine/types';
import { requireValue } from '@formulare/engine/required';

export type Person = 'applicant' | 'spouse';
export const isMarried: When = (d) => d.married === 'yes';

/** An answer that is only written on paper, never asked. */
const createWrittenField = (key: string, label: string, pdf: string, get: (data: Data) => string | null, check?: Field['check']): Field =>
  ({ key, label, pdf, check, derive: { when: isAlwaysTrue, get } });

// ---- People

const ADDRESS_PARTS = ['county', 'city', 'street', 'number', 'building', 'entrance', 'floor', 'apartment'];
const ROW_PARTS = ['name', 'cnp', 'idSeries', 'idNumber', ...ADDRESS_PARTS, 'phone'];
const livesInBucharest = (who: Person): When => (d) => /^bucure/i.test(String(d[`${who}_county`] ?? '').trim());

const createIdentityFields = (who: Person): Field[] => [
  { key: `${who}_name`, label: 'Numele și prenumele', req: true, auto: who === 'applicant' ? 'name' : undefined, hint: 'Ca în buletin' },
  { key: `${who}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true },
  { key: `${who}_idSeries`, label: 'Seria buletinului', w: 3, req: true, hint: 'Ex.: MZ' },
  { key: `${who}_idNumber`, label: 'Numărul buletinului', w: 3, req: true, hint: 'Ex.: 123456' },
];

const createPhoneField = (who: Person): Field =>
  ({ key: `${who}_phone`, label: 'Telefon', check: 'phone', tel: true, auto: who === 'applicant' ? 'tel' : undefined });

/** The shared address, plus the floor. The paper has no place for the sector, so it is written as the city. */
const createAddressQuestions = (who: Person): Field[] => {
  const asked = Object.fromEntries(['county', 'city', 'sector', 'street', 'number', 'building', 'entrance', 'apartment'].map((part) => [part, 'asked']));
  const fields = createAddressFields(who, asked, who === 'applicant').map((f): Field => {
    const field = { ...f, pdf: undefined };
    if (f.key === `${who}_city`) return { ...field, show: (d) => !livesInBucharest(who)(d) };
    if (f.key === `${who}_sector`) return { ...field, show: livesInBucharest(who) };
    if (f.key === `${who}_street`) return { ...field, req: false, hint: 'Lăsați gol dacă localitatea nu are străzi.' };
    return { ...field, w: ['number', 'building', 'entrance', 'apartment'].some((part) => f.key.endsWith(part)) ? 2 : field.w };
  });
  const apartment = requireValue(fields.pop(), 'the apartment, last of the address fields');
  return [...fields, { key: `${who}_floor`, label: 'Etaj', w: 2 }, apartment];
};

const getDetail = (d: Data, who: Person, part: string): string | null => {
  if (who === 'spouse' && !isMarried(d)) return null;
  const from = who === 'spouse' && d.spouse_sameAddress && ADDRESS_PARTS.includes(part) ? 'applicant' : who;
  if (part === 'city' && livesInBucharest(from)(d)) return d[`${from}_sector`] ? `Sector ${d[`${from}_sector`]}` : null;
  return d[`${from}_${part}`];
};

/** Writes one person's details on a printed row. `row` starts the names in layout.json. */
export const createPersonRow = (row: string, who: (data: Data) => Person): Field[] =>
  ROW_PARTS.map((part) => createWrittenField(`row_${row}_${part}`, part, `${row}_${part}`, (d) => getDetail(d, who(d), part), part === 'phone' ? 'phone' : undefined));

export const peopleSteps: Step[] = [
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
      { title: 'Adresa din buletinul soțului sau al soției', fields: showOnlyWhen((d) => isMarried(d) && !d.spouse_sameAddress, createAddressQuestions('spouse')) },
    ],
  },
];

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

/** One checklist; the paper gets DA or NU after every document, but only once the checklist is answered. */
export const createPapersStep = (papers: Paper[]): Step => {
  const options: Option[] = papers.map(({ key, label, hint, show }) => ({ value: key, label, hint, show }));
  const applies = (paper: Paper, d: Data) => !paper.show || paper.show(d);
  const isAnswered = (d: Data) => has(d, 'papers', 'none') || papers.some((p) => applies(p, d) && has(d, 'papers', p.key));
  return {
    group: 'Actele', title: 'Ce acte depuneți cu cererea?',
    intro: 'Pe cerere apare „DA” la actele bifate și „NU” la celelalte.',
    sections: [{ fields: [
      { key: 'papers', type: 'multi', label: 'Bifați actele pe care le aveți', req: true, options: [...options, { ...createOption('none', 'Nu am încă niciunul'), exclusive: true }] },
      ...papers.map((p) => createWrittenField(`paper_${p.key}`, p.label, `paper_${p.key}`,
        (d) => (isAnswered(d) ? (applies(p, d) && has(d, 'papers', p.key) ? 'DA' : 'NU') : null))),
    ] }],
  };
};

export const getPapersToAttach = (papers: Paper[], d: Data) =>
  papers.filter((p) => !p.show || p.show(d)).map((p) => (p.ifApplicable && !has(d, 'papers', p.key) ? `Dacă este cazul: ${p.attach[0].toLowerCase()}${p.attach.slice(1)}` : p.attach));

// ---- The end

const getToday = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};

export const createDefaults: Form['defaults'] = () => ({ spouse_sameAddress: true, signedOn: getToday() });

export const createFinalStep = (rows: Field[]): Step => ({
  group: 'Gata', title: 'Descărcați cererea', final: true,
  sections: [{ title: 'Ultimul detaliu', fields: [
    { key: 'signedOn', type: 'date', label: 'Data semnării', req: true },
    // Eight printed positions: DDMMYYYY.
    createWrittenField('signingDate', 'Data', 'signingDate', (d) => (/^\d{4}-\d\d-\d\d$/.test(d.signedOn ?? '') ? d.signedOn.split('-').reverse().join('') : null)),
    ...rows,
  ] }],
});

export const getSigningInstructions = (d: Data) => [
  isMarried(d) ? 'Tipăriți cererea. O semnați amândoi, dvs. și soțul sau soția, în josul paginii.' : 'Tipăriți cererea și semnați-o în josul paginii.',
  'Lăsați liber numărul de înregistrare de sus. Îl completează primăria (Direcția Fond Locativ).',
];

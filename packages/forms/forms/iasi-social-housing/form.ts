// Request for social housing from Iași City Hall, form BSL PO 01/F4.
// template.pdf was converted by us with LibreOffice from the official .doc on the "Direcția Fond Locativ" page of
// https://www.primaria-iasi.ro (published there on 15 July 2021).

import type { Data, Form } from '@formulare/engine/types';
import { createDefaults, createFinalStep, isMarried, createPapersStep, getPapersToAttach, applicantAndSpouseSteps, createPersonRow, getSigningInstructions } from './housing';
import type { Paper } from './housing';

const PAPERS: Paper[] = [
  { key: 'identity', label: 'Copie după buletin', hint: 'Cu domiciliul stabil în Iași. Dacă sunteți căsătorit(ă), și al soțului sau al soției.',
    attach: 'Copii după actele de identitate, ale dvs. și, dacă e cazul, ale soțului sau ale soției, cu domiciliul stabil în municipiul Iași' },
  { key: 'civilStatus', label: 'Copii după certificatele de naștere și de căsătorie', hint: 'Ale dvs. și, dacă e cazul, ale soțului sau soției.',
    attach: 'Copii după actele de stare civilă (certificate de naștere, de căsătorie), ale dvs. și, dacă e cazul, ale soțului sau ale soției' },
  { key: 'divorce', label: 'Copie după sentința de divorț', hint: 'Doar dacă este cazul. Definitivă și irevocabilă.', ifApplicable: true,
    attach: 'Copie după sentința definitivă și irevocabilă de divorț' },
  { key: 'housingDeclaration', label: 'Declarație notarială că nu aveți o locuință', hint: 'A dvs. și, dacă e cazul, a soțului sau a soției.',
    attach: 'Declarație notarială că nu dețineți o locuință în proprietate, a dvs. și, dacă e cazul, a soțului sau a soției' },
  { key: 'incomeDeclaration', label: 'Declarație notarială despre venituri', hint: 'A dvs., a soțului sau a soției și a celorlalți adulți din familie.',
    attach: 'Declarație notarială privind veniturile realizate, a dvs. și a tuturor adulților din familie' },
  { key: 'incomeProof', label: 'Dovada veniturilor nete din ultimele 12 luni', hint: 'Pentru aceleași persoane.',
    attach: 'Documente care dovedesc veniturile nete declarate, din ultimele 12 luni, pentru aceleași persoane' },
];

const form: Form = {
  prepare: ['Buletinul dvs.', 'Dacă sunteți căsătorit(ă): buletinul soțului sau al soției', 'Actele pe care le depuneți cu cererea, ca să le bifați. Lista o vedeți și la final.'],
  fileName: (answers) => ['cerere-locuinta-sociala', answers.applicant_name].filter(Boolean).join('-'),
  defaults: createDefaults,
  steps: [
    ...applicantAndSpouseSteps,
    createPapersStep(PAPERS),
    createFinalStep([
      ...createPersonRow('man', (answers) => (isApplicantWoman(answers) ? 'spouse' : 'applicant')),
      ...createPersonRow('woman', (answers) => (isApplicantWoman(answers) ? 'applicant' : 'spouse')),
    ]),
  ],
  after: (answers) => [
    ...getSigningInstructions(answers),
    'Pentru punctaj se adaugă și alte acte. Criteriile sunt într-o hotărâre a Consiliului Local; întrebați la Direcția Fond Locativ.',
    'În fiecare an, în septembrie, duceți adeverințe cu veniturile nete din ultimele 12 luni ale tuturor membrilor familiei. Termenul anual este 30 septembrie.',
    'Anunțați schimbările (venituri, membri ai familiei, loc de muncă, stare de sănătate) și înlocuiți actele care expiră.',
  ],
  attachments: (answers) => getPapersToAttach(PAPERS, answers),
};

export default form;

/**
 * Tells whether a CNP is a woman's. The CNP starts with an even digit for women.
 */
function isWoman(
  /** The CNP, if typed. */
  cnp?: string,
): boolean {
  return /^[2468]/.test(cnp ?? '');
}

/**
 * Tells whether a CNP is a man's. The CNP starts with an odd digit for men.
 */
function isMan(
  /** The CNP, if typed. */
  cnp?: string,
): boolean {
  return /^[1357]/.test(cnp ?? '');
}

/**
 * Tells whether the applicant goes on the row printed "Subsemnata" (woman) rather than "Subsemnatul" (man).
 * When the applicant's CNP does not tell, the spouse's decides.
 */
function isApplicantWoman(
  /** The user's answers. */
  answers: Data,
): boolean {
  return isWoman(answers.applicant_cnp) || (!isMan(answers.applicant_cnp) && isMarried(answers) && isMan(answers.spouse_cnp));
}

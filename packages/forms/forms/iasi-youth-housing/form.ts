// Request for a rented home for people up to 35 (built by ANL, the National Housing Agency) from Iași City Hall, form BSL PO 03/F1.
// template.pdf was converted by us with LibreOffice from the official .doc on the "Direcția Fond Locativ" page of
// https://www.primaria-iasi.ro (published there on 15 July 2021).

import type { Form } from '@formulare/engine/types';
import { createDefaults, createFinalStep, isMarried, createPapersStep, getPapersToAttach, applicantAndSpouseSteps, createPersonRow, getSigningInstructions } from '../iasi-social-housing/housing';
import type { Paper } from '../iasi-social-housing/housing';

const PAPERS: Paper[] = [
  { key: 'identity', label: 'Copie după buletinul meu', attach: 'Copie după actul dvs. de identitate' },
  { key: 'spouseIdentity', label: 'Copie după buletinul soțului sau al soției', show: isMarried, attach: 'Copie după actul de identitate al soțului sau al soției' },
  { key: 'birth', label: 'Copie legalizată după certificatul meu de naștere', attach: 'Copie legalizată după certificatul dvs. de naștere' },
  { key: 'spouseBirth', label: 'Copie după certificatul de naștere al soțului sau al soției', hint: 'Nu trebuie legalizată.', show: isMarried,
    attach: 'Copie după certificatul de naștere al soțului sau al soției (nelegalizată)' },
  { key: 'marriage', label: 'Certificatul de căsătorie', show: isMarried, attach: 'Certificatul de căsătorie' },
  { key: 'divorce', label: 'Sentința de divorț', hint: 'Doar dacă este cazul. Definitivă și irevocabilă.', ifApplicable: true, attach: 'Sentința definitivă și irevocabilă de divorț' },
  { key: 'housingDeclaration', label: 'Declarația autentificată despre locuințe',
    hint: 'Că nu ați înstrăinat, nu ați avut și nu aveți o locuință și nici nu stați cu chirie la stat, la municipiu sau la angajator. O dau toți adulții din familie.',
    attach: 'Declarație autentificată, a dvs. și a tuturor adulților din familie: că nu ați înstrăinat, nu ați deținut și nu dețineți o locuință în proprietate și că nu aveți altă locuință cu chirie de la stat, de la municipiul Iași sau, în Iași, de la angajator' },
  { key: 'workContract', label: 'Copie după contractul meu de muncă', hint: 'Conformă cu originalul.', attach: 'Copie după contractul dvs. de muncă, conformă cu originalul' },
  { key: 'employerCertificate', label: 'Adeverința mea de salariat', hint: 'Locul de muncă trebuie să fie în municipiul Iași.', attach: 'Adeverință de salariat pentru dvs., cu locul de muncă în municipiul Iași' },
];

const form: Form = {
  prepare: ['Buletinul dvs.', 'Dacă sunteți căsătorit(ă): buletinul soțului sau al soției', 'Actele pe care le depuneți cu cererea, ca să le bifați. Lista o vedeți și la final.'],
  fileName: (answers) => ['cerere-locuinta-anl', answers.applicant_name].filter(Boolean).join('-'),
  defaults: createDefaults,
  steps: [
    ...applicantAndSpouseSteps,
    createPapersStep(PAPERS),
    createFinalStep([...createPersonRow('applicant', () => 'applicant'), ...createPersonRow('spouse', () => 'spouse')]),
  ],
  after: (answers) => [
    ...getSigningInstructions(answers),
    'Pentru punctaj se adaugă și alte acte. Lista este în Anexa 2 la HCL Iași 13/2019, afișată la Direcția Fond Locativ, șos. Națională nr. 43, etajul 1.',
    'În fiecare an trebuie să dovediți că lucrați în municipiul Iași.',
    'Anunțați schimbările (locuință, loc de muncă, membri ai familiei, studii, venituri) și înlocuiți actele care expiră.',
  ],
  attachments: (answers) => getPapersToAttach(PAPERS, answers),
};

export default form;

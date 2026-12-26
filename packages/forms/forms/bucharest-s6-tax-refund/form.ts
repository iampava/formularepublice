// Bucharest, Sector 6: request to get back local taxes paid by mistake or in excess, for natural persons. Form F.PO.54.01.1.
// Source: https://taxelocale6.ro/impozite_taxe_primariesector6/formular-tip ("Cerere restituire.pdf", 2024-08).
// The list of papers and the ways to submit come from .../persoane-fizice on the same site.
// The words in italics on the paper (from "Subscrisa" to "reprezentată prin") are for companies only. Printed words to choose from are underlined.

import { isAlwaysTrue, getBankFromIban, hasChosen, showOnlyWhen, createOption } from '@formulare/engine/kit';
import type { Data, Form, When } from '@formulare/engine/types';
import { fillLines } from '../local-tax-certificate/form';
import { ID_TYPES, createAddressQuestions, hasAnswer, isFilled, joinParts, formatReadableDate, getStreetLine, getToday, createUnderlineField, getVillageOrSector, createWrittenField } from '../land-tax/shared';

const isPaidByBank = hasAnswer('payBy', 'bank');
const isPaidByPost = hasAnswer('payBy', 'postal');
const isProxy = hasAnswer('quality', 'proxy');

const REASONS: Record<string, string> = {
  twice: 'am plătit de două ori aceeași sumă',
  tooMuch: 'am plătit mai mult decât datoram',
  mistake: 'am plătit din greșeală',
};

const PAPERS: [value: string, label: string, hint: string | undefined, attach: string, show?: When][] = [
  ['identity', 'Buletinul sau pașaportul', undefined, 'Actul de identitate'],
  ['payment', 'Dovada plății', 'Chitanța, ordinul de plată etc.', 'Dovada plății'],
  ['statement', 'Extrasul de cont', undefined, 'Extrasul de cont'],
  ['mandate', 'Împuternicirea sau procura', 'În original sau copie legalizată', 'Împuternicirea sau procura, în original sau copie legalizată', isProxy],
  ['other', 'Altceva', undefined, ''],
];

const TAX_LINES = [44, 82];
const PAPER_LINES = [52, 82, 82, 82];

const form: Form = {
  prepare: ['Buletinul', 'Dovada plății: chitanța, ordinul de plată sau extrasul de cont', 'IBAN-ul, dacă vreți banii în cont'],
  fileName: (answers) => `cerere-restituire-sector-6-${answers.name || 'taxe'}`,
  defaults: () => ({ idType: 'CI', signingDate: getToday() }),
  unused: [
    'office_number', 'office_date', 'office_year', // filled in by the office
    // only for companies
    ...['name', 'code', 'code_suffix', 'country', 'county', 'postcode', 'city', 'village_or_sector', 'street', 'number', 'building', 'entrance', 'floor', 'apartment', 'phone', 'email', 'representative'].map((boxName) => `company_${boxName}`),
    'home_country', // after the printed "ROMÂNIA/": only for addresses abroad
    'id_cip', // the provisional identity card, too rare to ask
    'signature', 'signature_privacy', // by hand
  ],
  steps: [
    {
      group: 'Banii', title: 'Ce bani cereți înapoi?',
      sections: [{ fields: [
        { key: 'amount', label: 'Suma (lei)', w: 3, req: true, check: 'amount', pdf: 'amount', hint: 'Ex.: 250' },
        { key: 'tax', label: 'Ce ați plătit?', req: true, hint: 'Ex.: impozit pe clădire pentru anul 2026' },
        ...TAX_LINES.map((_, lineIndex) => createWrittenField(`tax_line${lineIndex + 1}`, (answers) => fillLines(answers.tax ?? '', TAX_LINES)[lineIndex])),
        { key: 'reason', type: 'choice', label: 'De ce vi se cuvin înapoi?', req: true, options: [
          createOption('twice', 'Am plătit de două ori'), createOption('tooMuch', 'Am plătit mai mult decât datoram'), createOption('mistake', 'Am plătit din greșeală'), createOption('other', 'Alt motiv')] },
        { key: 'otherReason', label: 'Care este motivul?', req: true, show: hasAnswer('reason', 'other'), hint: 'Pe scurt: pe formular are un singur rând.' },
        createWrittenField('reason', getReason),
      ] }],
    },
    {
      group: 'Banii', title: 'Cum ați plătit?',
      sections: [{ fields: [
        { key: 'paidBy', type: 'choice', label: 'Am plătit', req: true, options: [
          createOption('receipt', 'La ghișeu, cu chitanță'), createOption('postal', 'Prin mandat poștal'), createOption('bankOrder', 'Prin bancă, cu ordin de plată'), createOption('online', 'Online, cu cardul')] },
        { key: 'paymentNumber', label: 'Numărul documentului', w: 3, hint: 'De pe chitanță sau de pe dovada plății' },
        { key: 'paymentDate', label: 'Data plății', type: 'date', w: 3, req: true },
        createWrittenField('payment_document', getPaymentText),
        createUnderlineField('paid_receipt', 34.9, hasAnswer('paidBy', 'receipt')),
        createUnderlineField('paid_postal', 63, hasAnswer('paidBy', 'postal')),
        createUnderlineField('paid_bank', 63.3, hasAnswer('paidBy', 'bankOrder')),
      ] }],
    },
    {
      group: 'Datele dvs.', title: 'Cine sunteți?', intro: 'Datele persoanei care semnează cererea.',
      sections: [{ fields: [
        { key: 'name', label: 'Numele și prenumele', req: true, pdf: 'name', auto: 'name', hint: 'Ca în buletin' },
        { key: 'cnp', label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: 'cnp' },
        { key: 'idType', label: 'Actul de identitate', type: 'select', req: true, options: ID_TYPES },
        { key: 'idSeries', label: 'Seria', w: 2, pdf: 'id_series', hint: 'Dacă are' },
        { key: 'idNumber', label: 'Numărul', w: 4, req: true, pdf: 'id_number' },
        createUnderlineField('id_bi', 13.4, hasAnswer('idType', 'BI')), createUnderlineField('id_ci', 12.9, hasAnswer('idType', 'CI')), createUnderlineField('id_passport', 38, hasAnswer('idType', 'passport')),
        { key: 'quality', type: 'choice', label: 'Ce sunteți pentru bunul la care se referă plata?', req: true, options: [
          createOption('owner', 'Proprietar'), createOption('coOwner', 'Coproprietar', undefined, 'Bunul este al meu și al altcuiva'),
          createOption('proxy', 'Mandatar', undefined, 'Cer banii în numele altcuiva'), createOption('none', 'Niciuna', undefined, 'De exemplu, plata nu ține de un bun')] },
        createUnderlineField('quality_owner', 44.7, hasAnswer('quality', 'owner')), createUnderlineField('quality_co_owner', 54.5, hasAnswer('quality', 'coOwner')), createUnderlineField('quality_proxy', 41.6, isProxy),
      ] }],
    },
    {
      group: 'Datele dvs.', title: 'Unde locuiți?', intro: 'Adresa dvs. din buletin.',
      sections: [{ fields: [...createAddressQuestions('home', isAlwaysTrue, true), createWrittenField('home_village_or_sector', getVillageOrSector('home'))] }],
    },
    {
      group: 'Primirea banilor', title: 'Cum vreți să primiți banii?',
      sections: [{ fields: [
        { key: 'payBy', type: 'choice', label: 'Vreau banii', req: true, options: [
          createOption('bank', 'În contul bancar', 'pay_bank'), createOption('postal', 'Prin mandat poștal', 'pay_postal'), createOption('cash', 'De la casieria DGITL Sector 6', 'pay_cash')] },
        ...showOnlyWhen(isPaidByBank, [
          { key: 'iban', label: 'IBAN', req: true, check: 'iban', pdf: 'iban', fills: (iban) => ({ bank: getBankFromIban(iban) }) },
          { key: 'bank', label: 'Banca', w: 3, req: true, pdf: 'bank' },
          { key: 'bankBranch', label: 'Sucursala', w: 3, pdf: 'bank_branch', hint: 'Dacă o știți' },
        ]),
        ...showOnlyWhen(isPaidByPost, [
          { key: 'postalIsHome', type: 'quick', label: 'La adresa mea', show: isFilled('home_city'), set: (answers) => ({ postalAddress: getHomeLine(answers) }) },
          { key: 'postalAddress', label: 'Adresa la care să vină banii', req: true, pdf: 'postal_address' },
        ]),
      ] }],
    },
    {
      group: 'Actele', title: 'Ce acte depuneți cu cererea?', intro: 'Le trecem pe formular. Bifați doar ce depuneți.',
      sections: [{ fields: [
        { key: 'papers', type: 'multi', label: 'Actele', req: true, options: PAPERS.map(([value, label, hint, , show]) => ({ ...createOption(value, label, undefined, hint), show })) },
        { key: 'otherPaper', label: 'Ce alt act?', req: true, show: (answers) => hasChosen(answers, 'papers', 'other') },
        ...PAPER_LINES.map((_, lineIndex) => createWrittenField(`papers_line${lineIndex + 1}`, (answers) => fillLines(getPapers(answers).join('; '), PAPER_LINES)[lineIndex])),
      ] }],
    },
    {
      group: 'Gata', title: 'Descărcați cererea', final: true,
      sections: [{ title: 'Ultimul detaliu', fields: [{ key: 'signingDate', label: 'Data semnării', type: 'date', long: true, req: true, pdf: 'signing_date' }] }],
    },
  ],
  after: (answers) => [
    'Tipăriți cererea și semnați-o de două ori: la „Semnătura” și jos, la „Am luat cunoștință”.',
    'DGITL Sector 6 cere ca persoanele fizice să depună cererile online (Conectx, Avansis Online, ROePAS sau aplicația eSector6) ori prin poștă. Adresele sunt pe taxelocale6.ro, la „Persoane fizice”.',
    ...(isProxy(answers) ? ['Formularul nu are rând pentru numele persoanei pe care o reprezentați. Verificați că apare în împuternicire.'] : []),
    'Pentru întrebări: 021 413 77 90 sau asistenta@taxelocale6.ro.',
  ],
  attachments: getPapers,
};

export default form;

/**
 * Gets the reason for the refund, as it is written on the form.
 */
function getReason(
  /** The user's answers. */
  answers: Data,
): string | undefined {
  return answers.reason === 'other' ? answers.otherReason : REASONS[answers.reason];
}

/**
 * Gets how and with what document the user paid, on one line.
 */
function getPaymentText(
  /** The user's answers. */
  answers: Data,
) {
  const paymentDocument = joinParts([answers.paymentNumber && `nr. ${answers.paymentNumber}`, formatReadableDate(answers.paymentDate) && `din ${formatReadableDate(answers.paymentDate)}`], ' ');
  return answers.paidBy === 'online' ? joinParts(['plată online cu cardul', paymentDocument], ' ') : paymentDocument;
}

/**
 * Gets the papers the user attaches, as they are written on the form.
 */
function getPapers(
  /** The user's answers. */
  answers: Data,
): string[] {
  return PAPERS
    .filter(([value, , , , show]) => hasChosen(answers, 'papers', value) && (!show || show(answers)))
    .map(([value, , , attach]) => (value === 'other' ? answers.otherPaper ?? '' : attach)).filter(Boolean);
}

/**
 * Gets the user's home address on one line, to send the money to by post.
 */
function getHomeLine(
  /** The user's answers. */
  answers: Data,
) {
  return joinParts([getStreetLine('home', answers), answers.home_sector && /^bucure/i.test(`${answers.home_county ?? ''}`) ? `sector ${answers.home_sector}` : answers.home_village,
    /^bucure/i.test(`${answers.home_county ?? ''}`) ? 'București' : answers.home_city, !/^bucure/i.test(`${answers.home_county ?? ''}`) && answers.home_county && `jud. ${answers.home_county}`]);
}

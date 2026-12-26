// Bucharest, Sector 6: request to get back local taxes paid by mistake or in excess, for natural persons. Form F.PO.54.01.1.
// Source: https://taxelocale6.ro/impozite_taxe_primariesector6/formular-tip ("Cerere restituire.pdf", 2024-08).
// The list of papers and the ways to submit come from .../persoane-fizice on the same site.
// The words in italics on the paper (from "Subscrisa" to "reprezentată prin") are for companies only. Printed words to choose from are underlined.

import { getLabelledAnswer, getText } from '@formulare/engine/answers';
import { formatReadableDate, getToday } from '@formulare/engine/dates';
import { ID_TYPES, isAlwaysTrue, getBankFromIban, has, is, isFilled, showOnlyWhen, createOption } from '@formulare/engine/kit';
import { fillLines, joinParts } from '@formulare/engine/text';
import type { Data, Form, When } from '@formulare/engine/types';
import { createAddressQuestions, getStreetLine, getVillageOrSector } from '../../shared/addresses';
import { createUnderlineField, createWrittenPlaceField } from '../../shared/written-places';

const isPaidByBank = is('payBy', 'bank');
const isPaidByPost = is('payBy', 'postal');
const isProxy = is('quality', 'proxy');

const REASONS: Record<string, string> = {
  twice: 'am plătit de două ori aceeași sumă',
  tooMuch: 'am plătit mai mult decât datoram',
  mistake: 'am plătit din greșeală',
};
const getReason = (d: Data): string | null => {
  const refundReason = getText(d, 'reason');
  return refundReason === 'other' ? getText(d, 'otherReason') : REASONS[refundReason ?? ''] ?? null;
};

const getPaymentText = (d: Data) => {
  const paymentDate = formatReadableDate(getText(d, 'paymentDate'));
  const document = joinParts([getLabelledAnswer(d, 'paymentNumber', 'nr.'), paymentDate && `din ${paymentDate}`], ' ');
  return d.paidBy === 'online' ? joinParts(['plată online cu cardul', document], ' ') : document;
};

const PAPERS: [value: string, label: string, hint: string | undefined, attach: string, show?: When][] = [
  ['identity', 'Buletinul sau pașaportul', undefined, 'Actul de identitate'],
  ['payment', 'Dovada plății', 'Chitanța, ordinul de plată etc.', 'Dovada plății'],
  ['statement', 'Extrasul de cont', undefined, 'Extrasul de cont'],
  ['mandate', 'Împuternicirea sau procura', 'În original sau copie legalizată', 'Împuternicirea sau procura, în original sau copie legalizată', isProxy],
  ['other', 'Altceva', undefined, ''],
];
const getPapers = (d: Data): string[] => PAPERS
  .filter(([value, , , , show]) => has(d, 'papers', value) && (!show || show(d)))
  .map(([value, , , attach]) => (value === 'other' ? getText(d, 'otherPaper') ?? '' : attach)).filter(Boolean);

const getHomeLine = (d: Data) => {
  const homeCounty = getText(d, 'home_county') ?? '';
  const homeSector = getText(d, 'home_sector');
  const isHomeInBucharest = /^bucure/i.test(homeCounty);
  return joinParts([getStreetLine('home', d), homeSector && isHomeInBucharest ? `sector ${homeSector}` : getText(d, 'home_village'),
    isHomeInBucharest ? 'București' : getText(d, 'home_city'), !isHomeInBucharest && homeCounty && `jud. ${homeCounty}`]);
};

const TAX_LINES = [44, 82];
const PAPER_LINES = [52, 82, 82, 82];

const form: Form = {
  prepare: ['Buletinul', 'Dovada plății: chitanța, ordinul de plată sau extrasul de cont', 'IBAN-ul, dacă vreți banii în cont'],
  fileName: (d) => `cerere-restituire-sector-6-${d.name || 'taxe'}`,
  defaults: () => ({ idType: 'CI', signingDate: getToday() }),
  unused: [
    'office_number', 'office_date', 'office_year', // filled in by the office
    // only for companies
    ...['name', 'code', 'code_suffix', 'country', 'county', 'postcode', 'city', 'village_or_sector', 'street', 'number', 'building', 'entrance', 'floor', 'apartment', 'phone', 'email', 'representative'].map((p) => `company_${p}`),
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
        ...TAX_LINES.map((_, i) => createWrittenPlaceField(`tax_line${i + 1}`, (d) => fillLines(getText(d, 'tax') ?? '', TAX_LINES).at(i) ?? null)),
        { key: 'reason', type: 'choice', label: 'De ce vi se cuvin înapoi?', req: true, options: [
          createOption('twice', 'Am plătit de două ori'), createOption('tooMuch', 'Am plătit mai mult decât datoram'), createOption('mistake', 'Am plătit din greșeală'), createOption('other', 'Alt motiv')] },
        { key: 'otherReason', label: 'Care este motivul?', req: true, show: is('reason', 'other'), hint: 'Pe scurt: pe formular are un singur rând.' },
        createWrittenPlaceField('reason', getReason),
      ] }],
    },
    {
      group: 'Banii', title: 'Cum ați plătit?',
      sections: [{ fields: [
        { key: 'paidBy', type: 'choice', label: 'Am plătit', req: true, options: [
          createOption('receipt', 'La ghișeu, cu chitanță'), createOption('postal', 'Prin mandat poștal'), createOption('bankOrder', 'Prin bancă, cu ordin de plată'), createOption('online', 'Online, cu cardul')] },
        { key: 'paymentNumber', label: 'Numărul documentului', w: 3, hint: 'De pe chitanță sau de pe dovada plății' },
        { key: 'paymentDate', label: 'Data plății', type: 'date', w: 3, req: true },
        createWrittenPlaceField('payment_document', getPaymentText),
        createUnderlineField('paid_receipt', 34.9, is('paidBy', 'receipt')),
        createUnderlineField('paid_postal', 63, is('paidBy', 'postal')),
        createUnderlineField('paid_bank', 63.3, is('paidBy', 'bankOrder')),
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
        createUnderlineField('id_bi', 13.4, is('idType', 'BI')), createUnderlineField('id_ci', 12.9, is('idType', 'CI')), createUnderlineField('id_passport', 38, is('idType', 'passport')),
        { key: 'quality', type: 'choice', label: 'Ce sunteți pentru bunul la care se referă plata?', req: true, options: [
          createOption('owner', 'Proprietar'), createOption('coOwner', 'Coproprietar', undefined, 'Bunul este al meu și al altcuiva'),
          createOption('proxy', 'Mandatar', undefined, 'Cer banii în numele altcuiva'), createOption('none', 'Niciuna', undefined, 'De exemplu, plata nu ține de un bun')] },
        createUnderlineField('quality_owner', 44.7, is('quality', 'owner')), createUnderlineField('quality_co_owner', 54.5, is('quality', 'coOwner')), createUnderlineField('quality_proxy', 41.6, isProxy),
      ] }],
    },
    {
      group: 'Datele dvs.', title: 'Unde locuiți?', intro: 'Adresa dvs. din buletin.',
      sections: [{ fields: [...createAddressQuestions('home', isAlwaysTrue, true), createWrittenPlaceField('home_village_or_sector', getVillageOrSector('home'))] }],
    },
    {
      group: 'Primirea banilor', title: 'Cum vreți să primiți banii?',
      sections: [{ fields: [
        { key: 'payBy', type: 'choice', label: 'Vreau banii', req: true, options: [
          createOption('bank', 'În contul bancar', 'pay_bank'), createOption('postal', 'Prin mandat poștal', 'pay_postal'), createOption('cash', 'De la casieria DGITL Sector 6', 'pay_cash')] },
        ...showOnlyWhen(isPaidByBank, [
          { key: 'iban', label: 'IBAN', req: true, check: 'iban', pdf: 'iban', fills: (v) => ({ bank: getBankFromIban(v) }) },
          { key: 'bank', label: 'Banca', w: 3, req: true, pdf: 'bank' },
          { key: 'bankBranch', label: 'Sucursala', w: 3, pdf: 'bank_branch', hint: 'Dacă o știți' },
        ]),
        ...showOnlyWhen(isPaidByPost, [
          { key: 'postalIsHome', type: 'quick', label: 'La adresa mea', show: isFilled('home_city'), set: (d) => ({ postalAddress: getHomeLine(d) }) },
          { key: 'postalAddress', label: 'Adresa la care să vină banii', req: true, pdf: 'postal_address' },
        ]),
      ] }],
    },
    {
      group: 'Actele', title: 'Ce acte depuneți cu cererea?', intro: 'Le trecem pe formular. Bifați doar ce depuneți.',
      sections: [{ fields: [
        { key: 'papers', type: 'multi', label: 'Actele', req: true, options: PAPERS.map(([value, label, hint, , show]) => ({ ...createOption(value, label, undefined, hint), show })) },
        { key: 'otherPaper', label: 'Ce alt act?', req: true, show: (d) => has(d, 'papers', 'other') },
        ...PAPER_LINES.map((_, i) => createWrittenPlaceField(`papers_line${i + 1}`, (d) => fillLines(getPapers(d).join('; '), PAPER_LINES).at(i) ?? null)),
      ] }],
    },
    {
      group: 'Gata', title: 'Descărcați cererea', final: true,
      sections: [{ title: 'Ultimul detaliu', fields: [{ key: 'signingDate', label: 'Data semnării', type: 'date', long: true, req: true, pdf: 'signing_date' }] }],
    },
  ],
  after: (d) => [
    'Tipăriți cererea și semnați-o de două ori: la „Semnătura” și jos, la „Am luat cunoștință”.',
    'DGITL Sector 6 cere ca persoanele fizice să depună cererile online (Conectx, Avansis Online, ROePAS sau aplicația eSector6) ori prin poștă. Adresele sunt pe taxelocale6.ro, la „Persoane fizice”.',
    ...(isProxy(d) ? ['Formularul nu are rând pentru numele persoanei pe care o reprezentați. Verificați că apare în împuternicire.'] : []),
    'Pentru întrebări: 021 413 77 90 sau asistenta@taxelocale6.ro.',
  ],
  attachments: getPapers,
};

export default form;

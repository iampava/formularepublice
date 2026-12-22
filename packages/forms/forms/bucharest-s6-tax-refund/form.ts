// Bucharest, Sector 6: request to get back local taxes paid by mistake or in excess, for natural persons. Form F.PO.54.01.1.
// Source: https://taxelocale6.ro/impozite_taxe_primariesector6/formular-tip ("Cerere restituire.pdf", 2024-08).
// The list of papers and the ways to submit come from .../persoane-fizice on the same site.
// The words in italics on the paper (from "Subscrisa" to "reprezentată prin") are for companies only. Printed words to choose from are underlined.

import { always, bankFromIban, has, only, opt } from '@formulare/engine/kit';
import type { Data, Form, When } from '@formulare/engine/types';
import { fillLines } from '../local-tax-certificate/form';
import { ID_TYPES, address, is, isFilled, joined, readableDate, streetLine, today, underline, villageOrSector, written } from '../land-tax/shared';

const byBank = is('payBy', 'bank');
const byPost = is('payBy', 'postal');
const isProxy = is('quality', 'proxy');

const REASONS: Record<string, string> = {
  twice: 'am plătit de două ori aceeași sumă',
  tooMuch: 'am plătit mai mult decât datoram',
  mistake: 'am plătit din greșeală',
};
const reason = (d: Data): string | undefined => (d.reason === 'other' ? d.otherReason : REASONS[d.reason]);

const paymentText = (d: Data) => {
  const document = joined([d.paymentNumber && `nr. ${d.paymentNumber}`, readableDate(d.paymentDate) && `din ${readableDate(d.paymentDate)}`], ' ');
  return d.paidBy === 'online' ? joined(['plată online cu cardul', document], ' ') : document;
};

const PAPERS: [value: string, label: string, hint: string | undefined, attach: string, show?: When][] = [
  ['identity', 'Buletinul sau pașaportul', undefined, 'Actul de identitate'],
  ['payment', 'Dovada plății', 'Chitanța, ordinul de plată etc.', 'Dovada plății'],
  ['statement', 'Extrasul de cont', undefined, 'Extrasul de cont'],
  ['mandate', 'Împuternicirea sau procura', 'În original sau copie legalizată', 'Împuternicirea sau procura, în original sau copie legalizată', isProxy],
  ['other', 'Altceva', undefined, ''],
];
const papers = (d: Data): string[] => PAPERS
  .filter(([value, , , , show]) => has(d, 'papers', value) && (!show || show(d)))
  .map(([value, , , attach]) => (value === 'other' ? d.otherPaper ?? '' : attach)).filter(Boolean);

const homeLine = (d: Data) => joined([streetLine('home', d), d.home_sector && /^bucure/i.test(`${d.home_county ?? ''}`) ? `sector ${d.home_sector}` : d.home_village,
  /^bucure/i.test(`${d.home_county ?? ''}`) ? 'București' : d.home_city, !/^bucure/i.test(`${d.home_county ?? ''}`) && d.home_county && `jud. ${d.home_county}`]);

const TAX_LINES = [44, 82];
const PAPER_LINES = [52, 82, 82, 82];

const form: Form = {
  prepare: ['Buletinul', 'Dovada plății: chitanța, ordinul de plată sau extrasul de cont', 'IBAN-ul, dacă vreți banii în cont'],
  fileName: (d) => `cerere-restituire-sector-6-${d.name || 'taxe'}`,
  defaults: () => ({ idType: 'CI', signingDate: today() }),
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
        ...TAX_LINES.map((_, i) => written(`tax_line${i + 1}`, (d) => fillLines(d.tax ?? '', TAX_LINES)[i])),
        { key: 'reason', type: 'choice', label: 'De ce vi se cuvin înapoi?', req: true, options: [
          opt('twice', 'Am plătit de două ori'), opt('tooMuch', 'Am plătit mai mult decât datoram'), opt('mistake', 'Am plătit din greșeală'), opt('other', 'Alt motiv')] },
        { key: 'otherReason', label: 'Care este motivul?', req: true, show: is('reason', 'other'), hint: 'Pe scurt: pe formular are un singur rând.' },
        written('reason', reason),
      ] }],
    },
    {
      group: 'Banii', title: 'Cum ați plătit?',
      sections: [{ fields: [
        { key: 'paidBy', type: 'choice', label: 'Am plătit', req: true, options: [
          opt('receipt', 'La ghișeu, cu chitanță'), opt('postal', 'Prin mandat poștal'), opt('bankOrder', 'Prin bancă, cu ordin de plată'), opt('online', 'Online, cu cardul')] },
        { key: 'paymentNumber', label: 'Numărul documentului', w: 3, hint: 'De pe chitanță sau de pe dovada plății' },
        { key: 'paymentDate', label: 'Data plății', type: 'date', w: 3, req: true },
        written('payment_document', paymentText),
        underline('paid_receipt', 34.9, is('paidBy', 'receipt')),
        underline('paid_postal', 63, is('paidBy', 'postal')),
        underline('paid_bank', 63.3, is('paidBy', 'bankOrder')),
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
        underline('id_bi', 13.4, is('idType', 'BI')), underline('id_ci', 12.9, is('idType', 'CI')), underline('id_passport', 38, is('idType', 'passport')),
        { key: 'quality', type: 'choice', label: 'Ce sunteți pentru bunul la care se referă plata?', req: true, options: [
          opt('owner', 'Proprietar'), opt('coOwner', 'Coproprietar', undefined, 'Bunul este al meu și al altcuiva'),
          opt('proxy', 'Mandatar', undefined, 'Cer banii în numele altcuiva'), opt('none', 'Niciuna', undefined, 'De exemplu, plata nu ține de un bun')] },
        underline('quality_owner', 44.7, is('quality', 'owner')), underline('quality_co_owner', 54.5, is('quality', 'coOwner')), underline('quality_proxy', 41.6, isProxy),
      ] }],
    },
    {
      group: 'Datele dvs.', title: 'Unde locuiți?', intro: 'Adresa dvs. din buletin.',
      sections: [{ fields: [...address('home', always, true), written('home_village_or_sector', villageOrSector('home'))] }],
    },
    {
      group: 'Primirea banilor', title: 'Cum vreți să primiți banii?',
      sections: [{ fields: [
        { key: 'payBy', type: 'choice', label: 'Vreau banii', req: true, options: [
          opt('bank', 'În contul bancar', 'pay_bank'), opt('postal', 'Prin mandat poștal', 'pay_postal'), opt('cash', 'De la casieria DGITL Sector 6', 'pay_cash')] },
        ...only(byBank, [
          { key: 'iban', label: 'IBAN', req: true, check: 'iban', pdf: 'iban', fills: (v) => ({ bank: bankFromIban(v) }) },
          { key: 'bank', label: 'Banca', w: 3, req: true, pdf: 'bank' },
          { key: 'bankBranch', label: 'Sucursala', w: 3, pdf: 'bank_branch', hint: 'Dacă o știți' },
        ]),
        ...only(byPost, [
          { key: 'postalIsHome', type: 'quick', label: 'La adresa mea', show: isFilled('home_city'), set: (d) => ({ postalAddress: homeLine(d) }) },
          { key: 'postalAddress', label: 'Adresa la care să vină banii', req: true, pdf: 'postal_address' },
        ]),
      ] }],
    },
    {
      group: 'Actele', title: 'Ce acte depuneți cu cererea?', intro: 'Le trecem pe formular. Bifați doar ce depuneți.',
      sections: [{ fields: [
        { key: 'papers', type: 'multi', label: 'Actele', req: true, options: PAPERS.map(([value, label, hint, , show]) => ({ ...opt(value, label, undefined, hint), show })) },
        { key: 'otherPaper', label: 'Ce alt act?', req: true, show: (d) => has(d, 'papers', 'other') },
        ...PAPER_LINES.map((_, i) => written(`papers_line${i + 1}`, (d) => fillLines(papers(d).join('; '), PAPER_LINES)[i])),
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
  attachments: papers,
};

export default form;

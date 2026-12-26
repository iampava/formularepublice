// Request for a tax clearance certificate, for natural persons.
// `pdf` names refer to layout.json. Printed parts that this form never fills in, because someone else submits the request then:
// section B (shareholders asking about a company) and section D (notaries).

import { createAddressFields, isAlwaysTrue, combineConditions, createFieldFromList, hasChosen, showOnlyWhen, createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, When } from '@formulare/engine/types';

const isRepresented: When = (answers) => Boolean(answers.represented);
const hasBusiness: When = (answers) => hasChosen(answers, 'situations', 'business');
const hasDebts: When = (answers) => hasChosen(answers, 'situations', 'debts');
const hasReceivables: When = (answers) => hasChosen(answers, 'extras', 'receivables');

const form: Form = {
  prepare: [
    'Buletinul',
    'Dacă aveți PFA sau altă activitate independentă: codul fiscal și numărul din registrul comerțului',
    'Dacă aveți sume neplătite la ANAF: ce sunt și cât datorați',
  ],
  fileName: (answers) => `certificat-fiscal-${answers.name || 'cerere'}`,
  defaults: () => ({ copies: '1' }),
  unused: [
    'taxpayer_fax', 'representative_fax', // hardly anyone has one; the phone and e-mail are enough
    'signer_position', // only for people signing on behalf of an organisation
    'office_name', 'office_registration_number', 'office_registration_date', 'office_verifier_name', 'office_verifier_badge', // filled in by ANAF
  ],
  steps: [
    {
      group: 'Datele dvs.', title: 'Cine sunteți?',
      intro: 'Aveți cont în Spațiul Privat Virtual (SPV)? Puteți cere certificatul direct de acolo, fără formularul pe hârtie.',
      sections: [
        { fields: [
          { key: 'name', label: 'Numele și prenumele', req: true, pdf: 'taxpayer_name', auto: 'name', hint: 'Ca în buletin' },
          { key: 'cnp', label: 'CNP', req: true, check: 'cnp', numeric: true, show: (answers) => !answers.hasNif },
          { key: 'nif', label: 'NIF', req: true, numeric: true, show: (answers) => Boolean(answers.hasNif) },
          createWrittenField('taxpayerId', 'Cod de identificare fiscală', 'taxpayer_id', (answers) => (answers.hasNif ? answers.nif : answers.cnp)),
          { key: 'hasNif', type: 'check', label: 'Nu am CNP, am număr de identificare fiscală (NIF)' },
          { key: 'phone', label: 'Telefon', w: 3, check: 'phone', tel: true, auto: 'tel', pdf: 'taxpayer_phone' },
          { key: 'email', label: 'E-mail', w: 3, check: 'email', auto: 'email', pdf: 'taxpayer_email' },
        ] },
        { fields: [
          { key: 'represented', type: 'check', label: 'Completez pentru altcineva, ca împuternicit', hint: 'Scrieți peste tot datele persoanei pentru care cereți certificatul. Pe ale dvs. le cerem separat, la final.' },
        ] },
      ],
    },
    {
      group: 'Datele dvs.', title: 'Unde este domiciliul fiscal?',
      intro: 'De obicei este adresa din buletin. Dacă ați înregistrat altă adresă la ANAF, scrieți-o pe aceea.',
      sections: [{ fields: createAddressQuestions('taxpayer') }],
    },
    {
      group: 'Certificatul', title: 'Ce vreți să scrie pe certificat?',
      sections: [
        { fields: [
          { key: 'extras', type: 'multi', req: true, label: 'Aveți nevoie de ceva în plus pe certificat?', hint: 'Dacă nu vi s-a cerut nimic anume, alegeți prima variantă.', options: [
            createNoneOption('Nimic în plus'),
            createOption('breakdown', 'Lista detaliată a sumelor', undefined, 'Fiecare sumă datorată sau de primit înapoi, nu doar totalul'),
            createOption('grants', 'Informații pentru fonduri nerambursabile', undefined, 'Pentru verificarea eligibilității'),
            createOption('receivables', 'Banii pe care mi-i datorează autorități publice', undefined, 'Sume certe, lichide și exigibile, dovedite cu un document de la autoritate'),
            createOption('status', 'Precizări despre starea datoriilor mele', undefined, 'De exemplu, că sunt în executare silită sau că executarea este suspendată'),
          ] },
          createFieldFromList('grants', 'Fonduri nerambursabile', 'extras', 'grants', 'grants_no', 'grants_yes'),
          createFieldFromList('breakdown', 'Lista detaliată a sumelor', 'extras', 'breakdown', 'breakdown_no', 'breakdown_yes'),
          createFieldFromList('receivables', 'Sume de încasat de la autorități', 'extras', 'receivables', 'receivables_no', 'receivables_yes'),
        ] },
        { title: 'Banii de încasat de la autorități', fields: [...createAuthorityFields(1), ...createAuthorityFields(2)] },
        { fields: [
          { key: 'statusDetails', label: 'Ce precizări doriți?', req: true, show: (answers) => hasChosen(answers, 'extras', 'status'), pdf: 'status_details', hint: 'Pe scurt: locul de pe formular este mic.',
            suggest: ['Obligații în executare silită', 'Obligații cu executarea silită suspendată'] },
          { key: 'copies', label: 'Câte exemplare?', w: 3, req: true, numeric: true, pdf: 'copies' },
        ] },
      ],
    },
    {
      group: 'Certificatul', title: 'Vi se potrivește ceva de aici?',
      sections: [
        { fields: [
          { key: 'situations', type: 'multi', req: true, label: 'Bifați ce vi se potrivește', options: [
            createNoneOption('Nimic din listă'),
            createOption('business', 'Am PFA sau altă activitate independentă'),
            createOption('debts', 'Știu că am sume neplătite la ANAF', undefined, 'Cele neplătite până la sfârșitul lunii dinaintea depunerii cererii'),
            createOption('deregistration', 'Cer certificatul pentru radierea dintr-un registru', undefined, 'Registrul în care ați fost înregistrat, de exemplu registrul comerțului'),
          ] },
          { key: 'deregistration', type: 'choice', label: 'Radiere din registru', options: [createOption('yes', 'Da', 'deregistration_box')],
            derive: { when: isAlwaysTrue, get: (answers) => (hasChosen(answers, 'situations', 'deregistration') ? 'yes' : undefined) } },
        ] },
        { title: 'Activitatea independentă', fields: showOnlyWhen(hasBusiness, [
          { key: 'businessId', label: 'Codul fiscal al activității (CUI sau CIF)', w: 3 },
          createWrittenField('businessIdLine', 'CIF', 'taxpayer_business_id', (answers) => (hasBusiness(answers) && answers.businessId ? `CIF ${answers.businessId}` : undefined)),
          { key: 'registryNumber', label: 'Numărul din registrul comerțului', w: 3, pdf: 'taxpayer_registry_number', hint: 'Dacă aveți' },
        ]) },
        { title: 'Sumele neplătite, din evidența dvs.', fields: [...createDebtFields(1), ...createDebtFields(2), ...createDebtFields(3)] },
      ],
    },
    {
      group: 'Împuternicitul', title: 'Cine depune cererea ca împuternicit?', show: isRepresented,
      sections: [
        { fields: showOnlyWhen(isRepresented, [
          { key: 'representativeName', label: 'Numele și prenumele împuternicitului', req: true, pdf: 'representative_name', hint: 'Sau denumirea firmei' },
          { key: 'representativeId', label: 'CNP-ul împuternicitului', req: true, numeric: true, pdf: 'representative_id', hint: 'Sau codul fiscal al firmei' },
          { key: 'mandateNumber', label: 'Numărul împuternicirii', w: 3, req: true, pdf: 'representative_mandate_number' },
          { key: 'mandateDate', label: 'Data împuternicirii', type: 'date', long: true, w: 3, req: true, pdf: 'representative_mandate_date' },
          { key: 'representativePhone', label: 'Telefon', w: 3, check: 'phone', tel: true, pdf: 'representative_phone' },
          { key: 'representativeEmail', label: 'E-mail', w: 3, check: 'email', pdf: 'representative_email' },
        ]) },
        { fields: [{ key: 'representativeTick', type: 'choice', label: 'Reprezentare prin împuternicit', options: [createOption('yes', 'Da', 'representative_box')],
          derive: { when: isAlwaysTrue, get: (answers) => (isRepresented(answers) ? 'yes' : undefined) } }] },
      ],
    },
    {
      group: 'Împuternicitul', title: 'Ce adresă are împuternicitul?', show: isRepresented,
      sections: [{ fields: createAddressQuestions('representative').map((field): Field => ({
        ...field,
        show: field.show ? combineConditions(isRepresented, field.show) : isRepresented,
        derive: field.derive && { ...field.derive, when: combineConditions(isRepresented, field.derive.when) },
      })) }],
    },
    {
      group: 'Gata', title: 'Descărcați cererea', final: true,
      sections: [{ title: 'Ultimul detaliu', fields: [
        { key: 'signingToday', type: 'quick', label: 'Semnez astăzi', set: () => ({ signingDate: getTodayDate() }) },
        { key: 'signingDate', label: 'Data semnării', type: 'date', req: true },
        createWrittenField('signerName', 'Numele semnatarului', 'signer_name', (answers) => (isRepresented(answers) ? answers.representativeName : answers.name)),
        createSigningDatePartField('signingDay', 'Ziua', 'signing_day', 2),
        createSigningDatePartField('signingMonth', 'Luna', 'signing_month', 1),
        createSigningDatePartField('signingYear', 'Anul', 'signing_year', 0),
      ] }],
    },
  ],
  after: (answers) => [
    'Tipăriți cererea și semnați-o la pagina 4.',
    'Depuneți-o la registratura organului fiscal competent sau trimiteți-o prin poștă, cu scrisoare recomandată cu confirmare de primire.',
    'Prima pagină începe cu câteva rânduri din altă anexă a ordinului. Așa este publicat formularul oficial.',
    ...(hasBusiness(answers) ? ['Adăugați de mână sediul activității sau locul unde lucrați de fapt. Procedura ANAF îl cere, dar formularul nu are rând pentru el.'] : []),
  ],
  attachments: (answers) => [
    ...(isRepresented(answers) ? ['Actul de împuternicire trecut în cerere'] : []),
    ...(hasReceivables(answers) ? ['Documentul de la fiecare autoritate care vă datorează bani, în original, emis cu cel mult 20 de zile înainte de depunere'] : []),
  ],
};

export default form;

/**
 * A condition that holds when an answer is not empty.
 */
function isFilled(
  /** The key of the answer. */
  key: string,
): When {
  return (answers) => Boolean(answers[key]);
}

/**
 * The checklist option that rules out all the others.
 */
function createNoneOption(
  /** What the option says. */
  label: string,
) {
  return { ...createOption('none', label), exclusive: true };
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
): Field {
  return { key, label, pdf, derive: { when: isAlwaysTrue, get: getValue } };
}

/**
 * The shared address, plus the floor and postcode this form has. In Bucharest the city is not asked again.
 */
function createAddressQuestions(
  /** The prefix of the address keys, which is also the prefix of the PDF names. */
  addressKey: string,
): Field[] {
  const getPdfName = (part: string) => `${addressKey}_${part}`;
  const addressFields = createAddressFields(addressKey, {
    county: getPdfName('county'), city: getPdfName('city'), sector: getPdfName('sector'), street: getPdfName('street'),
    number: getPdfName('number'), building: getPdfName('building'), entrance: getPdfName('entrance'), apartment: getPdfName('apartment'),
  }).map((field): Field => {
    if (field.pdf === getPdfName('city')) return { ...field, derive: { when: (answers) => /^bucure[sșş]ti$/i.test(String(answers[`${addressKey}_county`] ?? '').trim()), get: () => 'București' } };
    if (field.pdf === getPdfName('street')) return { ...field, req: false, hint: 'Lăsați gol dacă localitatea nu are străzi.' };
    return field;
  });
  const apartmentField = addressFields.pop()!;
  return [...addressFields,
    { key: `${addressKey}_floor`, label: 'Etaj', w: 2, pdf: getPdfName('floor') },
    apartmentField,
    { key: `${addressKey}_postcode`, label: 'Cod poștal', w: 4, numeric: true, pdf: getPdfName('postcode') }];
}

/**
 * One row of the unpaid amounts table. The next row appears once this one is started.
 */
function createDebtFields(
  /** The row of the table, from 1. */
  rowNumber: number,
): Field[] {
  return showOnlyWhen((answers) => hasDebts(answers) && (rowNumber === 1 || isFilled(`debt${rowNumber - 1}_name`)(answers)), [
    { key: `debt${rowNumber}_name`, label: rowNumber === 1 ? 'Ce impozit sau contribuție?' : 'Altă sumă neplătită', req: rowNumber === 1, pdf: `debt${rowNumber}_name`, hint: rowNumber === 1 ? 'Ex.: impozit pe venit' : undefined },
    { key: `debt${rowNumber}_principal`, label: 'Suma de bază (lei)', check: 'amount', numeric: true, w: 3, pdf: `debt${rowNumber}_principal`, show: isFilled(`debt${rowNumber}_name`) },
    { key: `debt${rowNumber}_accessories`, label: 'Dobânzi și penalități (lei)', check: 'amount', numeric: true, w: 3, pdf: `debt${rowNumber}_accessories`, show: isFilled(`debt${rowNumber}_name`) },
  ]);
}

/**
 * A public authority that owes money to the applicant.
 */
function createAuthorityFields(
  /** Which authority, from 1. */
  authorityNumber: number,
): Field[] {
  return showOnlyWhen((answers) => hasReceivables(answers) && (authorityNumber === 1 || isFilled('authority1_name')(answers)), [
    { key: `authority${authorityNumber}_name`, label: authorityNumber === 1 ? 'Ce autoritate vă datorează bani?' : 'Altă autoritate', req: authorityNumber === 1, pdf: `authority${authorityNumber}_name`, hint: authorityNumber === 1 ? 'Ex.: Primăria Iași' : undefined },
    { key: `authority${authorityNumber}_document`, label: 'Numărul și data documentului primit de la ea', w: 4, req: true, show: isFilled(`authority${authorityNumber}_name`), pdf: `authority${authorityNumber}_document`, hint: 'Ex.: 123/05.03.2026' },
    { key: `authority${authorityNumber}_amount`, label: 'Suma (lei)', check: 'amount', numeric: true, w: 2, req: true, show: isFilled(`authority${authorityNumber}_name`), pdf: `authority${authorityNumber}_amount` },
  ]);
}

/**
 * Gives today's date as YYYY-MM-DD.
 */
function getTodayDate(): string {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((datePart) => String(datePart).padStart(2, '0')).join('-');
}

/**
 * One part of the signing date. The paper has separate places for day, month and year.
 */
function createSigningDatePartField(
  /** The key of the answer. */
  key: string,
  /** What the part is, for the summary. */
  label: string,
  /** Where it goes on the PDF. */
  pdf: string,
  /** The position of the part in YYYY-MM-DD: 0 for the year, 1 for the month, 2 for the day. */
  partIndex: number,
): Field {
  return createWrittenField(key, label, pdf, (answers) => (/^\d{4}-\d\d-\d\d$/.test(answers.signingDate ?? '') ? answers.signingDate.split('-')[partIndex] : undefined));
}

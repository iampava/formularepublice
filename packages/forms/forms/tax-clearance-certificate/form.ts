// Request for a tax clearance certificate, for natural persons.
// `pdf` names refer to layout.json. Printed parts that this form never fills in, because someone else submits the request then:
// section B (shareholders asking about a company) and section D (notaries).

import { createAddressFields, isAlwaysTrue, combineConditions, createFieldFromList, has, showOnlyWhen, createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, When } from '@formulare/engine/types';
import { requireValue } from '@formulare/engine/required';

const isRepresented: When = (d) => Boolean(d.represented);
const hasBusiness: When = (d) => has(d, 'situations', 'business');
const hasDebts: When = (d) => has(d, 'situations', 'debts');
const hasReceivables: When = (d) => has(d, 'extras', 'receivables');
const isFilled = (key: string): When => (d) => Boolean(d[key]);
const createNoneOption = (label: string) => ({ ...createOption('none', label), exclusive: true });

/** An answer that is only written on paper, never asked. */
const createWrittenField = (key: string, label: string, pdf: string, get: (data: Data) => string | null): Field =>
  ({ key, label, pdf, derive: { when: isAlwaysTrue, get } });

/** The shared address, plus the floor and postcode this form has. In Bucharest the city is not asked again. */
const createAddressQuestions = (who: string): Field[] => {
  const getPlaceKey = (part: string) => `${who}_${part}`;
  const fields = createAddressFields(who, {
    county: getPlaceKey('county'), city: getPlaceKey('city'), sector: getPlaceKey('sector'), street: getPlaceKey('street'),
    number: getPlaceKey('number'), building: getPlaceKey('building'), entrance: getPlaceKey('entrance'), apartment: getPlaceKey('apartment'),
  }).map((f): Field => {
    if (f.pdf === getPlaceKey('city')) return { ...f, derive: { when: (d) => /^bucure[sșş]ti$/i.test(String(d[`${who}_county`] ?? '').trim()), get: () => 'București' } };
    if (f.pdf === getPlaceKey('street')) return { ...f, req: false, hint: 'Lăsați gol dacă localitatea nu are străzi.' };
    return f;
  });
  const apartment = requireValue(fields.pop(), 'the apartment, last of the address fields');
  return [...fields,
    { key: `${who}_floor`, label: 'Etaj', w: 2, pdf: getPlaceKey('floor') },
    apartment,
    { key: `${who}_postcode`, label: 'Cod poștal', w: 4, numeric: true, pdf: getPlaceKey('postcode') }];
};

/** One row of the unpaid amounts table. The next row appears once this one is started. */
const createDebtFields = (n: number): Field[] => showOnlyWhen((d) => hasDebts(d) && (n === 1 || isFilled(`debt${n - 1}_name`)(d)), [
  { key: `debt${n}_name`, label: n === 1 ? 'Ce impozit sau contribuție?' : 'Altă sumă neplătită', req: n === 1, pdf: `debt${n}_name`, hint: n === 1 ? 'Ex.: impozit pe venit' : undefined },
  { key: `debt${n}_principal`, label: 'Suma de bază (lei)', check: 'amount', numeric: true, w: 3, pdf: `debt${n}_principal`, show: isFilled(`debt${n}_name`) },
  { key: `debt${n}_accessories`, label: 'Dobânzi și penalități (lei)', check: 'amount', numeric: true, w: 3, pdf: `debt${n}_accessories`, show: isFilled(`debt${n}_name`) },
]);

/** A public authority that owes money to the applicant. */
const createAuthorityFields = (n: number): Field[] => showOnlyWhen((d) => hasReceivables(d) && (n === 1 || isFilled('authority1_name')(d)), [
  { key: `authority${n}_name`, label: n === 1 ? 'Ce autoritate vă datorează bani?' : 'Altă autoritate', req: n === 1, pdf: `authority${n}_name`, hint: n === 1 ? 'Ex.: Primăria Iași' : undefined },
  { key: `authority${n}_document`, label: 'Numărul și data documentului primit de la ea', w: 4, req: true, show: isFilled(`authority${n}_name`), pdf: `authority${n}_document`, hint: 'Ex.: 123/05.03.2026' },
  { key: `authority${n}_amount`, label: 'Suma (lei)', check: 'amount', numeric: true, w: 2, req: true, show: isFilled(`authority${n}_name`), pdf: `authority${n}_amount` },
]);

const getToday = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};
/** The paper has separate places for day, month and year. */
const createDatePart = (key: string, label: string, pdf: string, index: number) =>
  createWrittenField(key, label, pdf, (d) => (/^\d{4}-\d\d-\d\d$/.test(d.signingDate ?? '') ? d.signingDate.split('-')[index] : null));

const form: Form = {
  prepare: [
    'Buletinul',
    'Dacă aveți PFA sau altă activitate independentă: codul fiscal și numărul din registrul comerțului',
    'Dacă aveți sume neplătite la ANAF: ce sunt și cât datorați',
  ],
  fileName: (d) => `certificat-fiscal-${d.name || 'cerere'}`,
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
          { key: 'cnp', label: 'CNP', req: true, check: 'cnp', numeric: true, show: (d) => !d.hasNif },
          { key: 'nif', label: 'NIF', req: true, numeric: true, show: (d) => Boolean(d.hasNif) },
          createWrittenField('taxpayerId', 'Cod de identificare fiscală', 'taxpayer_id', (d) => (d.hasNif ? d.nif : d.cnp)),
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
          { key: 'statusDetails', label: 'Ce precizări doriți?', req: true, show: (d) => has(d, 'extras', 'status'), pdf: 'status_details', hint: 'Pe scurt: locul de pe formular este mic.',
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
            derive: { when: isAlwaysTrue, get: (d) => (has(d, 'situations', 'deregistration') ? 'yes' : null) } },
        ] },
        { title: 'Activitatea independentă', fields: showOnlyWhen(hasBusiness, [
          { key: 'businessId', label: 'Codul fiscal al activității (CUI sau CIF)', w: 3 },
          createWrittenField('businessIdLine', 'CIF', 'taxpayer_business_id', (d) => (hasBusiness(d) && d.businessId ? `CIF ${d.businessId}` : null)),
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
          derive: { when: isAlwaysTrue, get: (d) => (isRepresented(d) ? 'yes' : null) } }] },
      ],
    },
    {
      group: 'Împuternicitul', title: 'Ce adresă are împuternicitul?', show: isRepresented,
      sections: [{ fields: createAddressQuestions('representative').map((f): Field => ({
        ...f,
        show: f.show ? combineConditions(isRepresented, f.show) : isRepresented,
        derive: f.derive && { ...f.derive, when: combineConditions(isRepresented, f.derive.when) },
      })) }],
    },
    {
      group: 'Gata', title: 'Descărcați cererea', final: true,
      sections: [{ title: 'Ultimul detaliu', fields: [
        { key: 'signingToday', type: 'quick', label: 'Semnez astăzi', set: () => ({ signingDate: getToday() }) },
        { key: 'signingDate', label: 'Data semnării', type: 'date', req: true },
        createWrittenField('signerName', 'Numele semnatarului', 'signer_name', (d) => (isRepresented(d) ? d.representativeName : d.name)),
        createDatePart('signingDay', 'Ziua', 'signing_day', 2),
        createDatePart('signingMonth', 'Luna', 'signing_month', 1),
        createDatePart('signingYear', 'Anul', 'signing_year', 0),
      ] }],
    },
  ],
  after: (d) => [
    'Tipăriți cererea și semnați-o la pagina 4.',
    'Depuneți-o la registratura organului fiscal competent sau trimiteți-o prin poștă, cu scrisoare recomandată cu confirmare de primire.',
    'Prima pagină începe cu câteva rânduri din altă anexă a ordinului. Așa este publicat formularul oficial.',
    ...(hasBusiness(d) ? ['Adăugați de mână sediul activității sau locul unde lucrați de fapt. Procedura ANAF îl cere, dar formularul nu are rând pentru el.'] : []),
  ],
  attachments: (d) => [
    ...(isRepresented(d) ? ['Actul de împuternicire trecut în cerere'] : []),
    ...(hasReceivables(d) ? ['Documentul de la fiecare autoritate care vă datorează bani, în original, emis cu cel mult 20 de zile înainte de depunere'] : []),
  ],
};

export default form;

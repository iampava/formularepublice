// The national car sale contract, Model 2026 ITL 054. The PDF is the one published by Iași city hall
// (https://www.primaria-iasi.ro); its header is blank, so it is not tied to a city.
// `pdf` names refer to layout.json. Either party may be the one typing, so nothing here has an `auto` (browser autofill).

import { parseAmount } from '@formulare/engine/amounts';
import { createAddressFields, isAlwaysTrue, combineConditions, isInBucharest, mirrorFieldsFrom, showOnlyWhen, createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, Step, When } from '@formulare/engine/types';
import { formatPrice, spellPrice } from './price';

type Party = 'seller' | 'buyer';

const isSellerHeir = combineConditions(isPerson('seller'), isTicked('seller_isHeir'));
const isTrailer = isTicked('isTrailer');

const form: Form = {
  prepare: [
    'Buletinul vânzătorului și al cumpărătorului',
    'Certificatul de înmatriculare (talonul)',
    'Cartea de identitate a vehiculului',
    'Actul cu care vânzătorul a obținut vehiculul, de exemplu contractul vechi',
    'Pentru firme: codul fiscal și datele persoanei care semnează',
  ],
  fileName: (answers) => ['contract-auto', answers.plate || answers.brand].filter(Boolean).join('-'),
  defaults: () => ({ seller_kind: 'person', buyer_kind: 'person' }),
  unused: [
    // Boxes A and B: the seller's local tax office. C and D: the buyer's (notes 2, 7 and 8 on the form).
    'office_a_number', 'office_a_date', 'office_a_year', 'office_a_role_number', 'office_a_original', 'office_a_copy',
    'office_b_first_name', 'office_b_last_name', 'office_b_position',
    'office_c_siruta', 'office_c_address', 'office_c_number', 'office_c_date', 'office_c_year', 'office_c_role_number',
    'office_d_first_name', 'office_d_last_name', 'office_d_position',
    'signature_seller', 'signature_buyer', 'copy_signature_seller', 'copy_signature_buyer', // signed by hand
  ],
  steps: [
    {
      group: 'Vânzătorul', title: 'Cine vinde?',
      intro: 'Contractul are loc pentru un singur vânzător și un singur cumpărător. Dacă sunt mai mulți, întrebați la taxe locale ce model folosiți.',
      sections: createPartySections('seller', 'Vânzătorul'),
    },
    { group: 'Vânzătorul', title: 'Ce adresă are vânzătorul?', intro: 'Adresa din buletin. La firme, sediul.', sections: createAddressSections('seller') },
    { group: 'Vânzătorul', title: 'Cine semnează pentru vânzător?', show: hasRepresentative('seller'), sections: createRepresentativeSections('seller') },
    { group: 'Cumpărătorul', title: 'Cine cumpără?', intro: 'Acum, datele cumpărătorului.', sections: createPartySections('buyer', 'Cumpărătorul') },
    { group: 'Cumpărătorul', title: 'Ce adresă are cumpărătorul?', intro: 'Adresa din buletin. La firme, sediul.', sections: createAddressSections('buyer') },
    { group: 'Cumpărătorul', title: 'Cine semnează pentru cumpărător?', show: hasRepresentative('buyer'), sections: createRepresentativeSections('buyer') },
    {
      group: 'Vehiculul', title: 'Ce vehicul se vinde?', intro: 'Datele sunt în certificatul de înmatriculare (talon). Lângă fiecare scriem litera rubricii.',
      sections: [{ fields: [
        { key: 'brand', label: 'Marca', w: 3, req: true, pdf: 'vehicle_brand', hint: 'Rubrica D.1' },
        { key: 'type', label: 'Tipul', w: 3, req: true, pdf: 'vehicle_type', hint: 'Rubrica D.2' },
        { key: 'vin', label: 'Numărul de identificare (seria de șasiu)', req: true, pdf: 'vehicle_vin', hint: 'Rubrica E' },
        { key: 'vinLengthNote', type: 'note', label: '', show: (answers) => getVinLength(answers) > 0 && getVinLength(answers) !== 17,
          text: (answers) => `De obicei are 17 caractere. Ați scris ${getVinLength(answers)}.` },
        { key: 'plate', label: 'Numărul de înmatriculare', w: 3, pdf: 'vehicle_plate', hint: 'Rubrica A. Ex.: IS 12 ABC' },
        { key: 'capacity', label: 'Capacitatea cilindrică (cm³)', w: 3, req: true, pdf: 'vehicle_capacity', show: negateCondition(isTrailer), hint: 'Rubrica P.1. La electrice, puterea de la P.2, de exemplu 100 kW.' },
        { key: 'inspectionDate', label: 'Până când este valabil ITP-ul?', type: 'date', long: true, w: 3, pdf: 'vehicle_inspectionDate' },
        { key: 'isTrailer', type: 'check', label: 'Este remorcă sau semiremorcă' },
        { key: 'mass', label: 'Masa maximă admisă (kg)', w: 3, req: true, check: 'amount', numeric: true, show: isTrailer, hint: 'Rubrica F.1. Pe contract o trecem în tone.' },
        createWrittenField('massLine', 'Greutatea maximă admisă, în tone', 'vehicle_mass', (answers) => {
          const kilograms = isTrailer(answers) ? parseAmount(answers.mass) : undefined;
          return kilograms === undefined ? undefined : String(kilograms / 1000).replace('.', ',');
        }),
      ] }],
    },
    {
      group: 'Vehiculul', title: 'Ce scrie în cartea de identitate a vehiculului?',
      sections: [
        { fields: [
          { key: 'identityCardNumber', label: 'Seria și numărul cărții', w: 3, req: true, pdf: 'vehicle_identityCardNumber', hint: 'Ex.: M123456' },
          { key: 'year', label: 'Anul fabricației', w: 3, req: true, numeric: true, pdf: 'vehicle_year' },
          { key: 'engineNumber', label: 'Seria motorului', w: 3, pdf: 'vehicle_engineNumber', show: negateCondition(isTrailer) },
          { key: 'euro', label: 'Norma Euro', w: 3, pdf: 'vehicle_euro', show: negateCondition(isTrailer), hint: 'Ex.: 6' },
        ] },
        { title: 'Cum a ajuns la vânzător?', fields: [
          { key: 'acquiredOn', label: 'De când îl are?', type: 'date', long: true, w: 3, req: true, pdf: 'vehicle_acquiredOn' },
          { key: 'acquiredBy', label: 'Cu ce act?', req: true, pdf: 'vehicle_acquiredBy', hint: 'Ex.: contract de vânzare din 05.03.2020, factură, certificat de moștenitor' },
        ] },
      ],
    },
    {
      group: 'Prețul', title: 'Cu ce preț se vinde?',
      sections: [{ fields: [
        { key: 'price', label: 'Prețul, în lei', w: 3, req: true, check: 'amount', numeric: true, hint: 'Doar cifre. Îl scriem noi și în litere.' },
        { key: 'priceNote', type: 'note', label: '', show: (answers) => Boolean(spellPrice(answers.price)), text: (answers) => `Pe contract va scrie: ${formatPrice(answers.price)} lei, adică ${spellPrice(answers.price)}.` },
        createWrittenField('priceFigures', 'Prețul în cifre', 'price', (answers) => formatPrice(answers.price)),
        createWrittenField('priceWords', 'Prețul în litere', 'price_words', (answers) => spellPrice(answers.price)),
      ] }],
    },
    {
      group: 'Gata', title: 'Descărcați contractul', final: true,
      sections: [{ title: 'Ultimele detalii', fields: [
        { key: 'signingToday', type: 'quick', label: 'Semnăm astăzi', set: () => ({ signingDate: getTodayDate() }) },
        { key: 'signingDate', label: 'Data contractului', type: 'date', long: true, w: 3, req: true, pdf: 'contract_date' },
        { key: 'signingPlace', label: 'Localitatea unde semnați', w: 3, req: true, pdf: 'contract_place' },
        { key: 'annexes', type: 'choice', label: 'Contractul are anexe?', req: true, hint: 'Alte foi pe care le atașați la contract.', options: [createOption('no', 'Nu', 'annexes_no'), createOption('yes', 'Da', 'annexes_yes')] },
      ] }],
    },
  ],
  after: () => [
    'Tipăriți contractul: un original și copii. Formularul prevede copii numerotate de la 1 la 4. Întrebați la taxe locale de câte aveți nevoie.',
    'Citiți punctul 5 înainte să semnați. Vânzătorul declară acolo că vehiculul este al lui, liber de sarcini, că l-a predat cu chei și acte și că a primit banii. Cumpărătorul declară că le-a primit și că a plătit.',
    'Semnați amândoi, fiecare în dreptul său. Doar pe copii, semnați și în dreapta jos, sub „Conform cu originalul”.',
    'Nu scrieți în casetele A, B, C și D. Pe A și B le completează biroul de taxe locale al vânzătorului, pe C și D cel al cumpărătorului. În B și D confirmă că vânzătorul, respectiv cumpărătorul, nu are datorii.',
    'Originalul rămâne la cumpărător. O copie însoțește declarația lui de impunere, iar alta se depune la serviciul de înmatriculări.',
    'Cumpărătorul trebuie să treacă vehiculul pe numele său în cel mult 90 de zile de la data contractului.',
  ],
  attachments: (answers) => [
    ...(isSellerHeir(answers) ? ['Certificatul de moștenitor sau, dacă nu există, sentința judecătorească'] : []),
    ...(answers.annexes === 'yes' ? ['Anexele contractului'] : []),
  ],
};

export default form;

/**
 * Turns a condition around: it holds when the given one does not.
 */
function negateCondition(
  /** The condition to turn around. */
  when: When,
): When {
  return (answers) => !when(answers);
}

/**
 * A condition that holds when a checkbox is ticked.
 */
function isTicked(
  /** The key of the checkbox. */
  key: string,
): When {
  return (answers) => Boolean(answers[key]);
}

/**
 * A condition that holds when the party is a company.
 */
function isCompany(
  /** The party to look at. */
  party: Party,
): When {
  return (answers) => answers[`${party}_kind`] === 'company';
}

/**
 * A condition that holds when the party is a person, not a company.
 */
function isPerson(
  /** The party to look at. */
  party: Party,
): When {
  return negateCondition(isCompany(party));
}

/**
 * A condition that holds when someone signs for the party. Companies always sign through someone.
 */
function hasRepresentative(
  /** The party to look at. */
  party: Party,
): When {
  return (answers) => isCompany(party)(answers) || Boolean(answers[`${party}_represented`]);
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
 * The questions about who a party is. The paper has the same places for both parties.
 */
function createPartySections(
  /** The party the questions are about. */
  party: Party,
  /** How the party is called in the first question, such as "Vânzătorul". */
  partyLabel: string,
): Step['sections'] {
  return [
    { fields: [
      { key: `${party}_kind`, type: 'choice', label: `${partyLabel} este`, req: true, options: [createOption('person', 'O persoană'), createOption('company', 'O firmă')] },
      { key: `${party}_personName`, label: 'Numele și prenumele', req: true, show: isPerson(party), hint: 'Ca în buletin' },
      { key: `${party}_companyName`, label: 'Denumirea firmei', req: true, show: isCompany(party) },
      createWrittenField(`${party}_nameLine`, 'Numele', `${party}_name`, (answers) => (isCompany(party)(answers) ? answers[`${party}_companyName`] : answers[`${party}_personName`])),
      { key: `${party}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, show: combineConditions(isPerson(party), negateCondition(isTicked(`${party}_hasNif`))) },
      { key: `${party}_nif`, label: 'NIF', req: true, numeric: true, show: combineConditions(isPerson(party), isTicked(`${party}_hasNif`)) },
      { key: `${party}_cui`, label: 'Codul fiscal al firmei (CUI)', req: true, show: isCompany(party) },
      createWrittenField(`${party}_taxIdLine`, 'Codul de identificare fiscală', `${party}_taxId`,
        (answers) => (isCompany(party)(answers) ? answers[`${party}_cui`] : answers[`${party}_hasNif`] ? answers[`${party}_nif`] : answers[`${party}_cnp`])),
      { key: `${party}_idSeries`, label: 'Seria actului', w: 2, pdf: `${party}_idSeries`, show: isPerson(party), hint: 'Ex.: MZ' },
      { key: `${party}_idNumber`, label: 'Numărul actului', w: 4, req: true, pdf: `${party}_idNumber`, show: isPerson(party), hint: 'Din buletin sau pașaport' },
      { key: `${party}_phone`, label: 'Telefon', w: 3, check: 'phone', tel: true, pdf: `${party}_phone` },
      { key: `${party}_email`, label: 'E-mail', w: 3, check: 'email', pdf: `${party}_email` },
    ] },
    { title: 'Doar dacă este cazul', fields: showOnlyWhen(isPerson(party), [
      ...(party === 'seller' ? [{ key: 'seller_isHeir', type: 'check', label: 'Vinde un vehicul moștenit', hint: 'Pe contract scriem că vinde în calitate de moștenitor.' } satisfies Field] : []),
      { key: `${party}_represented`, type: 'check', label: 'Semnează altcineva în locul său', hint: 'Notele contractului vorbesc despre reprezentant doar la firme. Întrebați înainte la taxe locale.' },
      { key: `${party}_hasNif`, type: 'check', label: 'Nu are CNP, are număr de identificare fiscală (NIF)' },
    ]) },
  ];
}

/**
 * The questions about one address. The paper has one place for "satul/sectorul".
 */
function createAddressQuestions(
  /** The prefix of the address keys: "seller", "seller_fiscal" etc. */
  addressKey: string,
): Field[] {
  const isAbroad = isTicked(`${addressKey}_abroad`);
  const isBucharestAddress = combineConditions(negateCondition(isAbroad), isInBucharest(addressKey));
  const isInBucharestByCounty: When = (answers) => !isAbroad(answers) && /^bucure[sșş]ti$/i.test(String(answers[`${addressKey}_county`] ?? '').trim());
  const getPdfName = (part: string) => `${addressKey}_${part}`;
  const addressFieldByPart = Object.fromEntries(createAddressFields(addressKey, {
    county: getPdfName('county'), city: getPdfName('city'), sector: 'asked here, written by placeLine', street: getPdfName('street'),
    number: getPdfName('number'), building: getPdfName('building'), entrance: getPdfName('entrance'), apartment: getPdfName('apartment'),
  }).map((field) => [field.key.slice(addressKey.length + 1), field]));
  return [
    { ...addressFieldByPart.county, show: negateCondition(isAbroad) },
    { ...addressFieldByPart.city, label: 'Orașul sau comuna', derive: { when: isInBucharestByCounty, get: () => 'București' } },
    { ...addressFieldByPart.sector, pdf: undefined, show: isBucharestAddress },
    { key: `${addressKey}_village`, label: 'Satul', w: 3, hint: 'Doar la comune', show: negateCondition(isBucharestAddress) },
    createWrittenField(`${addressKey}_placeLine`, 'Satul sau sectorul', getPdfName('place'),
      (answers) => (isBucharestAddress(answers) ? answers[`${addressKey}_sector`] && `Sector ${answers[`${addressKey}_sector`]}` : answers[`${addressKey}_village`])),
    { key: `${addressKey}_postcode`, label: 'Codul poștal', w: 3, pdf: getPdfName('postcode') },
    { ...addressFieldByPart.street, req: false, hint: 'Lăsați gol dacă nu există străzi.' },
    { ...addressFieldByPart.number },
    { ...addressFieldByPart.building },
    { ...addressFieldByPart.entrance },
    { key: `${addressKey}_floor`, label: 'Etaj', w: 2, pdf: getPdfName('floor') },
    { ...addressFieldByPart.apartment },
    { key: `${addressKey}_abroad`, type: 'check', label: 'Adresa este în altă țară' },
    { key: `${addressKey}_country`, label: 'Țara', req: true, pdf: getPdfName('country'), show: isAbroad },
  ];
}

/**
 * The party's address and, when it is another one, its fiscal address.
 */
function createAddressSections(
  /** The party the address belongs to. */
  party: Party,
): Step['sections'] {
  return [
    { fields: [
      ...createAddressQuestions(party),
      { key: `${party}_otherFiscal`, type: 'check', label: 'Domiciliul fiscal este la altă adresă' },
    ] },
    { title: 'Domiciliul fiscal', fields: mirrorFieldsFrom(negateCondition(isTicked(`${party}_otherFiscal`)), party, new RegExp(`^${party}_fiscal`), createAddressQuestions(`${party}_fiscal`)) },
  ];
}

/**
 * The questions about who signs for the party, and the role written next to the name.
 */
function createRepresentativeSections(
  /** The party that is represented. */
  party: Party,
): Step['sections'] {
  return [{ fields: [
    ...showOnlyWhen(hasRepresentative(party), [
      { key: `${party}_repName`, label: 'Numele și prenumele', req: true, pdf: `${party}_rep_name` },
      { key: `${party}_repCnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: `${party}_rep_taxId` },
      { key: `${party}_repIdSeries`, label: 'Seria actului', w: 2, pdf: `${party}_rep_idSeries`, hint: 'Ex.: MZ' },
      { key: `${party}_repIdNumber`, label: 'Numărul actului', w: 4, req: true, pdf: `${party}_rep_idNumber`, hint: 'Din buletin sau pașaport' },
      { key: `${party}_repPhone`, label: 'Telefon', w: 3, check: 'phone', tel: true, pdf: `${party}_rep_phone` },
      { key: `${party}_repEmail`, label: 'E-mail', w: 3, check: 'email', pdf: `${party}_rep_email` },
      { key: `${party}_repRole`, label: 'În ce calitate semnează?', req: true, suggest: ['Administrator', 'Împuternicit', 'Mandatar'], hint: 'Ex.: administrator' },
    ]),
    createWrittenField(`${party}_roleLine`, 'În calitate de', `${party}_role`, (answers) => [
      party === 'seller' && isSellerHeir(answers) && 'moștenitor',
      hasRepresentative(party)(answers) && answers[`${party}_repRole`],
    ].filter(Boolean).join(' / ') || undefined),
  ] }];
}

// ---- The final screen

/**
 * Gives today's date as YYYY-MM-DD.
 */
function getTodayDate(): string {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((datePart) => String(datePart).padStart(2, '0')).join('-');
}

/**
 * Counts the characters of the typed VIN, without the spaces around it.
 */
function getVinLength(
  /** The user's answers. */
  answers: Data,
): number {
  return String(answers.vin ?? '').trim().length;
}

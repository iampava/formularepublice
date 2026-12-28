// The national car sale contract, Model 2026 ITL 054. The PDF is the one published by Iași city hall
// (https://www.primaria-iasi.ro); its header is blank, so it is not tied to a city.
// `pdf` names refer to layout.json. Either party may be the one typing, so nothing here has an `auto` (browser autofill).

import { getFlag, getLabelledAnswer, getText } from '@formulare/engine/answers';
import { parseAmount } from '@formulare/engine/amounts';
import { createAddressFields, combineConditions, isInBucharest, mirrorFieldsFrom, showOnlyWhen, createOption, createWrittenField } from '@formulare/engine/kit';
import type { Data, Field, Form, Step, When } from '@formulare/engine/types';
import { getToday } from '@formulare/engine/dates';
import { formatPrice, spellPrice } from './price';

type Party = 'seller' | 'buyer';

const negateCondition = (when: When): When => (d) => !when(d);
const isTicked = (key: string): When => (d) => Boolean(d[key]);
const isCompany = (p: Party): When => (d) => d[`${p}_kind`] === 'company';
const isPerson = (p: Party) => negateCondition(isCompany(p));
/** Companies always sign through someone. */
const hasRepresentative = (p: Party): When => (d) => isCompany(p)(d) || Boolean(d[`${p}_represented`]);
const isSellerHeir = combineConditions(isPerson('seller'), isTicked('seller_isHeir'));
const isTrailer = isTicked('isTrailer');

// ---- The two parties. The paper has the same places for both.

const createPartySections = (p: Party, the: string): Step['sections'] => [
  { fields: [
    { key: `${p}_kind`, type: 'choice', label: `${the} este`, req: true, options: [createOption('person', 'O persoană'), createOption('company', 'O firmă')] },
    { key: `${p}_personName`, label: 'Numele și prenumele', req: true, show: isPerson(p), hint: 'Ca în buletin' },
    { key: `${p}_companyName`, label: 'Denumirea firmei', req: true, show: isCompany(p) },
    createWrittenField(`${p}_nameLine`, `${p}_name`, (d) => getText(d, isCompany(p)(d) ? `${p}_companyName` : `${p}_personName`), { label: 'Numele' }),
    { key: `${p}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, show: combineConditions(isPerson(p), negateCondition(isTicked(`${p}_hasNif`))) },
    { key: `${p}_nif`, label: 'NIF', req: true, numeric: true, show: combineConditions(isPerson(p), isTicked(`${p}_hasNif`)) },
    { key: `${p}_cui`, label: 'Codul fiscal al firmei (CUI)', req: true, show: isCompany(p) },
    createWrittenField(`${p}_taxIdLine`, `${p}_taxId`, (d) => getText(d, isCompany(p)(d) ? `${p}_cui` : getFlag(d, `${p}_hasNif`) ? `${p}_nif` : `${p}_cnp`), { label: 'Codul de identificare fiscală' }),
    { key: `${p}_idSeries`, label: 'Seria actului', w: 2, pdf: `${p}_idSeries`, show: isPerson(p), hint: 'Ex.: MZ' },
    { key: `${p}_idNumber`, label: 'Numărul actului', w: 4, req: true, pdf: `${p}_idNumber`, show: isPerson(p), hint: 'Din buletin sau pașaport' },
    { key: `${p}_phone`, label: 'Telefon', w: 3, check: 'phone', tel: true, pdf: `${p}_phone` },
    { key: `${p}_email`, label: 'E-mail', w: 3, check: 'email', pdf: `${p}_email` },
  ] },
  { title: 'Doar dacă este cazul', fields: showOnlyWhen(isPerson(p), [
    ...(p === 'seller' ? [{ key: 'seller_isHeir', type: 'check', label: 'Vinde un vehicul moștenit', hint: 'Pe contract scriem că vinde în calitate de moștenitor.' } satisfies Field] : []),
    { key: `${p}_represented`, type: 'check', label: 'Semnează altcineva în locul său', hint: 'Notele contractului vorbesc despre reprezentant doar la firme. Întrebați înainte la taxe locale.' },
    { key: `${p}_hasNif`, type: 'check', label: 'Nu are CNP, are număr de identificare fiscală (NIF)' },
  ]) },
];

/** `k` is "seller", "seller_fiscal" etc. The paper has one place for "satul/sectorul". */
const createAddressQuestions = (k: string): Field[] => {
  const isAbroad = isTicked(`${k}_abroad`);
  const isBucharestAddress = combineConditions(negateCondition(isAbroad), isInBucharest(k));
  const isInBucharestByCounty: When = (d) => !isAbroad(d) && /^bucure[sșş]ti$/i.test(String(d[`${k}_county`] ?? '').trim());
  const getPlaceKey = (part: string) => `${k}_${part}`;
  const addressFields = createAddressFields(k, {
    county: getPlaceKey('county'), city: getPlaceKey('city'), sector: 'asked here, written by placeLine', street: getPlaceKey('street'),
    number: getPlaceKey('number'), building: getPlaceKey('building'), entrance: getPlaceKey('entrance'), apartment: getPlaceKey('apartment'),
  });
  const getAddressField = (part: string): Field => {
    const addressField = addressFields.find((f) => f.key === getPlaceKey(part));
    if (addressField == null) throw new Error(`Adresa nu are câmpul ${getPlaceKey(part)}`);
    return addressField;
  };
  return [
    { ...getAddressField('county'), show: negateCondition(isAbroad) },
    { ...getAddressField('city'), label: 'Orașul sau comuna', derive: { when: isInBucharestByCounty, get: () => 'București' } },
    { ...getAddressField('sector'), pdf: undefined, show: isBucharestAddress },
    { key: `${k}_village`, label: 'Satul', w: 3, hint: 'Doar la comune', show: negateCondition(isBucharestAddress) },
    createWrittenField(`${k}_placeLine`, getPlaceKey('place'), (d) => (isBucharestAddress(d) ? getLabelledAnswer(d, `${k}_sector`, 'Sector') : getText(d, `${k}_village`)), { label: 'Satul sau sectorul' }),
    { key: `${k}_postcode`, label: 'Codul poștal', w: 3, pdf: getPlaceKey('postcode') },
    { ...getAddressField('street'), req: false, hint: 'Lăsați gol dacă nu există străzi.' },
    { ...getAddressField('number') },
    { ...getAddressField('building') },
    { ...getAddressField('entrance') },
    { key: `${k}_floor`, label: 'Etaj', w: 2, pdf: getPlaceKey('floor') },
    { ...getAddressField('apartment') },
    { key: `${k}_abroad`, type: 'check', label: 'Adresa este în altă țară' },
    { key: `${k}_country`, label: 'Țara', req: true, pdf: getPlaceKey('country'), show: isAbroad },
  ];
};

const createAddressSections = (p: Party): Step['sections'] => [
  { fields: [
    ...createAddressQuestions(p),
    { key: `${p}_otherFiscal`, type: 'check', label: 'Domiciliul fiscal este la altă adresă' },
  ] },
  { title: 'Domiciliul fiscal', fields: mirrorFieldsFrom(negateCondition(isTicked(`${p}_otherFiscal`)), p, new RegExp(`^${p}_fiscal`), createAddressQuestions(`${p}_fiscal`)) },
];

const createRepresentativeSections = (p: Party): Step['sections'] => [{ fields: [
  ...showOnlyWhen(hasRepresentative(p), [
    { key: `${p}_repName`, label: 'Numele și prenumele', req: true, pdf: `${p}_rep_name` },
    { key: `${p}_repCnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: `${p}_rep_taxId` },
    { key: `${p}_repIdSeries`, label: 'Seria actului', w: 2, pdf: `${p}_rep_idSeries`, hint: 'Ex.: MZ' },
    { key: `${p}_repIdNumber`, label: 'Numărul actului', w: 4, req: true, pdf: `${p}_rep_idNumber`, hint: 'Din buletin sau pașaport' },
    { key: `${p}_repPhone`, label: 'Telefon', w: 3, check: 'phone', tel: true, pdf: `${p}_rep_phone` },
    { key: `${p}_repEmail`, label: 'E-mail', w: 3, check: 'email', pdf: `${p}_rep_email` },
    { key: `${p}_repRole`, label: 'În ce calitate semnează?', req: true, suggest: ['Administrator', 'Împuternicit', 'Mandatar'], hint: 'Ex.: administrator' },
  ]),
  createWrittenField(`${p}_roleLine`, `${p}_role`, (d) => [
    p === 'seller' && isSellerHeir(d) && 'moștenitor',
    hasRepresentative(p)(d) && d[`${p}_repRole`],
  ].filter(Boolean).join(' / ') || null, { label: 'În calitate de' }),
] }];

// ---- The final screen

const getVinLength = (d: Data) => String(d.vin ?? '').trim().length;

const form: Form = {
  prepare: [
    'Buletinul vânzătorului și al cumpărătorului',
    'Certificatul de înmatriculare (talonul)',
    'Cartea de identitate a vehiculului',
    'Actul cu care vânzătorul a obținut vehiculul, de exemplu contractul vechi',
    'Pentru firme: codul fiscal și datele persoanei care semnează',
  ],
  fileName: (d) => ['contract-auto', d.plate || d.brand].filter(Boolean).join('-'),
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
        { key: 'vinLengthNote', type: 'note', label: '', show: (d) => getVinLength(d) > 0 && getVinLength(d) !== 17,
          text: (d) => `De obicei are 17 caractere. Ați scris ${getVinLength(d)}.` },
        { key: 'plate', label: 'Numărul de înmatriculare', w: 3, pdf: 'vehicle_plate', hint: 'Rubrica A. Ex.: IS 12 ABC' },
        { key: 'capacity', label: 'Capacitatea cilindrică (cm³)', w: 3, req: true, pdf: 'vehicle_capacity', show: negateCondition(isTrailer), hint: 'Rubrica P.1. La electrice, puterea de la P.2, de exemplu 100 kW.' },
        { key: 'inspectionDate', label: 'Până când este valabil ITP-ul?', type: 'date', long: true, w: 3, pdf: 'vehicle_inspectionDate' },
        { key: 'isTrailer', type: 'check', label: 'Este remorcă sau semiremorcă' },
        { key: 'mass', label: 'Masa maximă admisă (kg)', w: 3, req: true, check: 'amount', numeric: true, show: isTrailer, hint: 'Rubrica F.1. Pe contract o trecem în tone.' },
        createWrittenField('massLine', 'vehicle_mass', (d) => {
          const kilograms = isTrailer(d) ? parseAmount(d.mass) : null;
          return kilograms == null ? null : String(kilograms / 1000).replace('.', ',');
        }, { label: 'Greutatea maximă admisă, în tone' }),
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
        { key: 'priceNote', type: 'note', label: '', show: (d) => Boolean(spellPrice(d.price)), text: (d) => `Pe contract va scrie: ${formatPrice(d.price)} lei, adică ${spellPrice(d.price)}.` },
        createWrittenField('priceFigures', 'price', (d) => formatPrice(d.price), { label: 'Prețul în cifre' }),
        createWrittenField('priceWords', 'price_words', (d) => spellPrice(d.price), { label: 'Prețul în litere' }),
      ] }],
    },
    {
      group: 'Gata', title: 'Descărcați contractul', final: true,
      sections: [{ title: 'Ultimele detalii', fields: [
        { key: 'signingToday', type: 'quick', label: 'Semnăm astăzi', set: () => ({ signingDate: getToday() }) },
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
  attachments: (d) => [
    ...(isSellerHeir(d) ? ['Certificatul de moștenitor sau, dacă nu există, sentința judecătorească'] : []),
    ...(d.annexes === 'yes' ? ['Anexele contractului'] : []),
  ],
};

export default form;

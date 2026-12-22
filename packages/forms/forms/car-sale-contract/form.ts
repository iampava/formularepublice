// The national car sale contract, Model 2026 ITL 054. The PDF is the one published by Iași city hall
// (https://www.primaria-iasi.ro); its header is blank, so it is not tied to a city.
// `pdf` names refer to layout.json. Either party may be the one typing, so nothing here has an `auto` (browser autofill).

import { parseAmount } from '@formulare/engine/amounts';
import { addressFields, always, and, inBucharest, mirrorFrom, only, opt } from '@formulare/engine/kit';
import type { Data, Field, Form, Step, When } from '@formulare/engine/types';
import { priceInFigures, priceInWords } from './price';

type Party = 'seller' | 'buyer';

const not = (when: When): When => (d) => !when(d);
const ticked = (key: string): When => (d) => Boolean(d[key]);
const isCompany = (p: Party): When => (d) => d[`${p}_kind`] === 'company';
const isPerson = (p: Party) => not(isCompany(p));
/** Companies always sign through someone. */
const hasRepresentative = (p: Party): When => (d) => isCompany(p)(d) || Boolean(d[`${p}_represented`]);
const sellerIsHeir = and(isPerson('seller'), ticked('seller_isHeir'));
const isTrailer = ticked('isTrailer');

/** An answer that is only written on paper, never asked. */
const written = (key: string, label: string, pdf: string, get: (data: Data) => string | undefined): Field =>
  ({ key, label, pdf, derive: { when: always, get } });

// ---- The two parties. The paper has the same places for both.

const who = (p: Party, the: string): Step['sections'] => [
  { fields: [
    { key: `${p}_kind`, type: 'choice', label: `${the} este`, req: true, options: [opt('person', 'O persoană'), opt('company', 'O firmă')] },
    { key: `${p}_personName`, label: 'Numele și prenumele', req: true, show: isPerson(p), hint: 'Ca în buletin' },
    { key: `${p}_companyName`, label: 'Denumirea firmei', req: true, show: isCompany(p) },
    written(`${p}_nameLine`, 'Numele', `${p}_name`, (d) => (isCompany(p)(d) ? d[`${p}_companyName`] : d[`${p}_personName`])),
    { key: `${p}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, show: and(isPerson(p), not(ticked(`${p}_hasNif`))) },
    { key: `${p}_nif`, label: 'NIF', req: true, numeric: true, show: and(isPerson(p), ticked(`${p}_hasNif`)) },
    { key: `${p}_cui`, label: 'Codul fiscal al firmei (CUI)', req: true, show: isCompany(p) },
    written(`${p}_taxIdLine`, 'Codul de identificare fiscală', `${p}_taxId`,
      (d) => (isCompany(p)(d) ? d[`${p}_cui`] : d[`${p}_hasNif`] ? d[`${p}_nif`] : d[`${p}_cnp`])),
    { key: `${p}_idSeries`, label: 'Seria actului', w: 2, pdf: `${p}_idSeries`, show: isPerson(p), hint: 'Ex.: MZ' },
    { key: `${p}_idNumber`, label: 'Numărul actului', w: 4, req: true, pdf: `${p}_idNumber`, show: isPerson(p), hint: 'Din buletin sau pașaport' },
    { key: `${p}_phone`, label: 'Telefon', w: 3, check: 'phone', tel: true, pdf: `${p}_phone` },
    { key: `${p}_email`, label: 'E-mail', w: 3, check: 'email', pdf: `${p}_email` },
  ] },
  { title: 'Doar dacă este cazul', fields: only(isPerson(p), [
    ...(p === 'seller' ? [{ key: 'seller_isHeir', type: 'check', label: 'Vinde un vehicul moștenit', hint: 'Pe contract scriem că vinde în calitate de moștenitor.' } satisfies Field] : []),
    { key: `${p}_represented`, type: 'check', label: 'Semnează altcineva în locul său', hint: 'Notele contractului vorbesc despre reprezentant doar la firme. Întrebați înainte la taxe locale.' },
    { key: `${p}_hasNif`, type: 'check', label: 'Nu are CNP, are număr de identificare fiscală (NIF)' },
  ]) },
];

/** `k` is "seller", "seller_fiscal" etc. The paper has one place for "satul/sectorul". */
const address = (k: string): Field[] => {
  const abroad = ticked(`${k}_abroad`);
  const bucharest = and(not(abroad), inBucharest(k));
  const inBucharestByCounty: When = (d) => !abroad(d) && /^bucure[sșş]ti$/i.test(String(d[`${k}_county`] ?? '').trim());
  const place = (part: string) => `${k}_${part}`;
  const byPart = Object.fromEntries(addressFields(k, {
    county: place('county'), city: place('city'), sector: 'asked here, written by placeLine', street: place('street'),
    number: place('number'), building: place('building'), entrance: place('entrance'), apartment: place('apartment'),
  }).map((f) => [f.key.slice(k.length + 1), f]));
  return [
    { ...byPart.county, show: not(abroad) },
    { ...byPart.city, label: 'Orașul sau comuna', derive: { when: inBucharestByCounty, get: () => 'București' } },
    { ...byPart.sector, pdf: undefined, show: bucharest },
    { key: `${k}_village`, label: 'Satul', w: 3, hint: 'Doar la comune', show: not(bucharest) },
    written(`${k}_placeLine`, 'Satul sau sectorul', place('place'), (d) => (bucharest(d) ? d[`${k}_sector`] && `Sector ${d[`${k}_sector`]}` : d[`${k}_village`])),
    { key: `${k}_postcode`, label: 'Codul poștal', w: 3, pdf: place('postcode') },
    { ...byPart.street, req: false, hint: 'Lăsați gol dacă nu există străzi.' },
    { ...byPart.number },
    { ...byPart.building },
    { ...byPart.entrance },
    { key: `${k}_floor`, label: 'Etaj', w: 2, pdf: place('floor') },
    { ...byPart.apartment },
    { key: `${k}_abroad`, type: 'check', label: 'Adresa este în altă țară' },
    { key: `${k}_country`, label: 'Țara', req: true, pdf: place('country'), show: abroad },
  ];
};

const addresses = (p: Party): Step['sections'] => [
  { fields: [
    ...address(p),
    { key: `${p}_otherFiscal`, type: 'check', label: 'Domiciliul fiscal este la altă adresă' },
  ] },
  { title: 'Domiciliul fiscal', fields: mirrorFrom(not(ticked(`${p}_otherFiscal`)), p, new RegExp(`^${p}_fiscal`), address(`${p}_fiscal`)) },
];

const representative = (p: Party): Step['sections'] => [{ fields: [
  ...only(hasRepresentative(p), [
    { key: `${p}_repName`, label: 'Numele și prenumele', req: true, pdf: `${p}_rep_name` },
    { key: `${p}_repCnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: `${p}_rep_taxId` },
    { key: `${p}_repIdSeries`, label: 'Seria actului', w: 2, pdf: `${p}_rep_idSeries`, hint: 'Ex.: MZ' },
    { key: `${p}_repIdNumber`, label: 'Numărul actului', w: 4, req: true, pdf: `${p}_rep_idNumber`, hint: 'Din buletin sau pașaport' },
    { key: `${p}_repPhone`, label: 'Telefon', w: 3, check: 'phone', tel: true, pdf: `${p}_rep_phone` },
    { key: `${p}_repEmail`, label: 'E-mail', w: 3, check: 'email', pdf: `${p}_rep_email` },
    { key: `${p}_repRole`, label: 'În ce calitate semnează?', req: true, suggest: ['Administrator', 'Împuternicit', 'Mandatar'], hint: 'Ex.: administrator' },
  ]),
  written(`${p}_roleLine`, 'În calitate de', `${p}_role`, (d) => [
    p === 'seller' && sellerIsHeir(d) && 'moștenitor',
    hasRepresentative(p)(d) && d[`${p}_repRole`],
  ].filter(Boolean).join(' / ') || undefined),
] }];

// ---- The final screen

const today = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};

const vinLength = (d: Data) => String(d.vin ?? '').trim().length;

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
      sections: who('seller', 'Vânzătorul'),
    },
    { group: 'Vânzătorul', title: 'Ce adresă are vânzătorul?', intro: 'Adresa din buletin. La firme, sediul.', sections: addresses('seller') },
    { group: 'Vânzătorul', title: 'Cine semnează pentru vânzător?', show: hasRepresentative('seller'), sections: representative('seller') },
    { group: 'Cumpărătorul', title: 'Cine cumpără?', intro: 'Acum, datele cumpărătorului.', sections: who('buyer', 'Cumpărătorul') },
    { group: 'Cumpărătorul', title: 'Ce adresă are cumpărătorul?', intro: 'Adresa din buletin. La firme, sediul.', sections: addresses('buyer') },
    { group: 'Cumpărătorul', title: 'Cine semnează pentru cumpărător?', show: hasRepresentative('buyer'), sections: representative('buyer') },
    {
      group: 'Vehiculul', title: 'Ce vehicul se vinde?', intro: 'Datele sunt în certificatul de înmatriculare (talon). Lângă fiecare scriem litera rubricii.',
      sections: [{ fields: [
        { key: 'brand', label: 'Marca', w: 3, req: true, pdf: 'vehicle_brand', hint: 'Rubrica D.1' },
        { key: 'type', label: 'Tipul', w: 3, req: true, pdf: 'vehicle_type', hint: 'Rubrica D.2' },
        { key: 'vin', label: 'Numărul de identificare (seria de șasiu)', req: true, pdf: 'vehicle_vin', hint: 'Rubrica E' },
        { key: 'vinLengthNote', type: 'note', label: '', show: (d) => vinLength(d) > 0 && vinLength(d) !== 17,
          text: (d) => `De obicei are 17 caractere. Ați scris ${vinLength(d)}.` },
        { key: 'plate', label: 'Numărul de înmatriculare', w: 3, pdf: 'vehicle_plate', hint: 'Rubrica A. Ex.: IS 12 ABC' },
        { key: 'capacity', label: 'Capacitatea cilindrică (cm³)', w: 3, req: true, pdf: 'vehicle_capacity', show: not(isTrailer), hint: 'Rubrica P.1. La electrice, puterea de la P.2, de exemplu 100 kW.' },
        { key: 'inspectionDate', label: 'Până când este valabil ITP-ul?', type: 'date', long: true, w: 3, pdf: 'vehicle_inspectionDate' },
        { key: 'isTrailer', type: 'check', label: 'Este remorcă sau semiremorcă' },
        { key: 'mass', label: 'Masa maximă admisă (kg)', w: 3, req: true, check: 'amount', numeric: true, show: isTrailer, hint: 'Rubrica F.1. Pe contract o trecem în tone.' },
        written('massLine', 'Greutatea maximă admisă, în tone', 'vehicle_mass', (d) => {
          const kilograms = isTrailer(d) ? parseAmount(d.mass) : undefined;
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
          { key: 'engineNumber', label: 'Seria motorului', w: 3, pdf: 'vehicle_engineNumber', show: not(isTrailer) },
          { key: 'euro', label: 'Norma Euro', w: 3, pdf: 'vehicle_euro', show: not(isTrailer), hint: 'Ex.: 6' },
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
        { key: 'priceNote', type: 'note', label: '', show: (d) => Boolean(priceInWords(d.price)), text: (d) => `Pe contract va scrie: ${priceInFigures(d.price)} lei, adică ${priceInWords(d.price)}.` },
        written('priceFigures', 'Prețul în cifre', 'price', (d) => priceInFigures(d.price)),
        written('priceWords', 'Prețul în litere', 'price_words', (d) => priceInWords(d.price)),
      ] }],
    },
    {
      group: 'Gata', title: 'Descărcați contractul', final: true,
      sections: [{ title: 'Ultimele detalii', fields: [
        { key: 'signingToday', type: 'quick', label: 'Semnăm astăzi', set: () => ({ signingDate: today() }) },
        { key: 'signingDate', label: 'Data contractului', type: 'date', long: true, w: 3, req: true, pdf: 'contract_date' },
        { key: 'signingPlace', label: 'Localitatea unde semnați', w: 3, req: true, pdf: 'contract_place' },
        { key: 'annexes', type: 'choice', label: 'Contractul are anexe?', req: true, hint: 'Alte foi pe care le atașați la contract.', options: [opt('no', 'Nu', 'annexes_no'), opt('yes', 'Da', 'annexes_yes')] },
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
    ...(sellerIsHeir(d) ? ['Certificatul de moștenitor sau, dacă nu există, sentința judecătorească'] : []),
    ...(d.annexes === 'yes' ? ['Anexele contractului'] : []),
  ],
};

export default form;

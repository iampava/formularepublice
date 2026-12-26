// Constanța: declaring a vehicle for the local vehicle tax, for natural persons.
// Source: https://www.spit-ct.ro/documente-declarare-persoane-fizice/
// (ITL-005_2026-Declaratie-fiscala-pentru-stabilirea-impozitului_taxei-pe-mijloacele-de-transport.pdf), which also lists the papers to bring.
//
// The paper has a table per category, with room for 50 vehicles. We ask for one or two, and work out the table from the engine capacity.
// Not supported, so left out of layout.json: motorcycles (they fit in more than one table), tractors, buses, vehicles that are only
// registered by the city, more than two vehicles of a kind, and the block for companies.

import { createAddressFields, isAlwaysTrue, combineConditions, has, mirrorFieldsFrom, showOnlyWhen, createOption } from '@formulare/engine/kit';
import { parseAmount } from '@formulare/engine/amounts';
import type { Data, Field, Form, Section, Step, When } from '@formulare/engine/types';
import { requireValue } from '@formulare/engine/required';

/** An answer that is only written on paper, never asked. */
const createWrittenField = (key: string, label: string, pdf: string, get: (data: Data) => string | null): Field =>
  ({ key, label, pdf, derive: { when: isAlwaysTrue, get } });
const createTickedField = (key: string, label: string, pdf: string, when: When): Field =>
  ({ key, label, type: 'choice', options: [createOption('yes', 'Da', pdf)], derive: { when: isAlwaysTrue, get: (d) => (when(d) ? 'yes' : null) } });

// ---- Vehicles

const VEHICLES = [1, 2] as const;
const isDeclared = (n: number): When => (d) => n === 1 || Boolean(d.second);
const isKind = (n: number, ...kinds: string[]): When => (d) => kinds.includes(d[`vehicle${n}_kind`]);
const hasEngine = (n: number) => isKind(n, 'car', 'van');
const isPower = (n: number, power: string): When => (d) => hasEngine(n)(d) && d[`vehicle${n}_power`] === power;

/** Upper limit of the engine capacity, in cm³, of each table for cars. */
const CAR_TABLES: [string, number][] = [['car1600', 1600], ['car2000', 2000], ['car2600', 2600], ['car3000', 3000], ['carOver3000', Infinity]];
const getTableFor = (d: Data, n: number): string | null => {
  if (!isDeclared(n)(d)) return null;
  const kind = d[`vehicle${n}_kind`];
  if (kind !== 'car') return kind;
  if (isPower(n, 'electric')(d)) return 'car1600'; // no engine capacity, so within "up to 1600 cm³"
  const capacity = parseAmount(String(d[`vehicle${n}_capacity`] ?? ''));
  return capacity == null ? null : requireValue(CAR_TABLES.find(([, max]) => capacity <= max), `a car table for ${capacity} cm³`)[0];
};
/** The vehicle on a row of a table, if any. */
const getVehicleAt = (d: Data, table: string, row: number): number | null => VEHICLES.filter((n) => getTableFor(d, n) === table).at(row - 1) ?? null;

const formatDate = (iso = '') => (/^\d{4}-\d\d-\d\d$/.test(iso) ? iso.split('-').reverse().join('.') : null);
const createCell = (table: string, row: number, column: string, answer: string, applies: (n: number) => When = () => isAlwaysTrue): Field =>
  createWrittenField(`${table}_${row}_${column}`, column, `${table}_${row}_${column}`, (d) => {
    const n = getVehicleAt(d, table, row);
    if (!n || !applies(n)(d)) return null;
    const value = d[`vehicle${n}_${answer}`];
    return answer === 'acquiredOn' ? formatDate(value) : value;
  });
const createTableRow = (table: string, row: number): Field[] => {
  const shared = [createCell(table, row, 'make', 'make'), createCell(table, row, 'acquired_on', 'acquiredOn'), createCell(table, row, 'chassis', 'chassis'), createCell(table, row, 'year', 'year')];
  if (table === 'trailer') return [...shared, createCell(table, row, 'total_mass', 'mass')];
  const burnsFuel = (n: number): When => (d) => !isPower(n, 'electric')(d);
  return [...shared, createCell(table, row, 'engine', 'engine'), createCell(table, row, 'capacity', 'capacity', burnsFuel), createCell(table, row, 'emissions', 'emissions', burnsFuel)];
};
const allTables = [...CAR_TABLES.map(([table]) => table), 'van', 'trailer'].flatMap((table) => VEHICLES.flatMap((row) => createTableRow(table, row)));

/** One line for all vehicles of a kind, naming the vehicle because the paper doesn't say which one it is about. */
const createVehicleField = (key: string, label: string, pdf: string, power: string, answer: string, unit: string): Field =>
  createWrittenField(key, label, pdf, (d) => VEHICLES
    .filter((n) => isDeclared(n)(d) && isPower(n, power)(d) && d[`vehicle${n}_${answer}`])
    .map((n) => `${d[`vehicle${n}_make`] ?? ''}: ${d[`vehicle${n}_${answer}`]} ${unit}`.replace(/^: /, '')).join('; ') || null);

const createVehicleSteps = (n: number): Step[] => {
  const isVehicleDeclared = isDeclared(n);
  const getKey = (name: string) => `vehicle${n}_${name}`;
  const group = n === 1 ? 'Vehiculul' : 'Al doilea vehicul';
  return [
    {
      group, title: n === 1 ? 'Ce vehicul ați cumpărat?' : 'Care este al doilea vehicul?', show: isVehicleDeclared,
      sections: [{ fields: showOnlyWhen(isVehicleDeclared, [
        { key: getKey('kind'), type: 'choice', label: 'Ce fel de vehicul este?', req: true, hint: 'Pentru motociclete, tractoare, microbuze sau vehicule înregistrate la primărie, cereți formularul pe hârtie la SPIT.', options: [
          createOption('car', 'Mașină', undefined, 'Pe formular: „autoturism”'),
          createOption('van', 'Autoutilitară sau alt vehicul', undefined, 'Cu masa totală maximă autorizată de cel mult 12 tone'),
          createOption('trailer', 'Remorcă, semiremorcă sau rulotă'),
        ] },
        { key: getKey('power'), type: 'choice', label: 'Cu ce merge?', req: true, show: hasEngine(n), options: [createOption('fuel', 'Benzină, motorină sau GPL'), createOption('hybrid', 'Hibrid'), createOption('electric', 'Doar electric')] },
        { key: getKey('make'), label: 'Marca și tipul', w: 3, req: true, hint: 'Ex.: Dacia Logan' },
        { key: getKey('acquiredOn'), label: 'Data la care l-ați cumpărat', type: 'date', w: 3, req: true },
      ]) }],
    },
    {
      group, title: 'Ce scrie în actele vehiculului?', intro: 'Găsiți datele în cartea de identitate a vehiculului.', show: isVehicleDeclared,
      sections: [
        { fields: showOnlyWhen(isVehicleDeclared, [
          { key: getKey('chassis'), label: 'Seria de șasiu', req: true, hint: 'Se mai numește număr de identificare sau VIN. De obicei are 17 caractere.' },
          { key: getKey('engine'), label: 'Seria motorului', w: 3, show: hasEngine(n) },
          { key: getKey('capacity'), label: 'Capacitatea cilindrică (cm³)', w: 3, req: true, check: 'number', numeric: true, show: (d) => isPower(n, 'fuel')(d) || isPower(n, 'hybrid')(d), hint: 'Ex.: 1461' },
          { key: getKey('mass'), label: 'Masa totală', w: 3, req: true, show: isKind(n, 'trailer'), hint: 'Cu unitatea de măsură. Ex.: 750 kg' },
          { key: getKey('year'), label: 'Anul fabricației', w: 3, req: true, check: 'number', numeric: true },
          { key: getKey('emissions'), label: 'Norma de poluare', type: 'select', w: 3, req: true, show: (d) => isPower(n, 'fuel')(d) || isPower(n, 'hybrid')(d),
            options: [createOption('Non-Euro', 'Non-Euro'), ...['0', '1', '2', '3', '4', '5', '6'].map((e) => createOption(`E${e}`, `Euro ${e}`))] },
          { key: getKey('co2'), label: 'Emisiile de CO₂ (g/km)', w: 3, req: true, check: 'number', numeric: true, show: isPower(n, 'hybrid') },
          { key: getKey('kilowatts'), label: 'Puterea motorului (kW)', w: 3, req: true, check: 'number', numeric: true, show: isPower(n, 'electric') },
        ]) },
        ...(n === 1 ? [{ fields: [{ key: 'second', type: 'check', label: 'Declar și al doilea vehicul' }] } satisfies Section] : []),
      ],
    },
  ];
};

// ---- Owners

const hasOwner = (n: number): When => (d) => n === 1 || Number(d.coowners ?? 0) >= n - 1;

const createIdentityFields = (who: string, self: boolean): Field[] => [
  { key: `${who}_name`, label: 'Numele și prenumele', req: true, pdf: `${who}_name`, auto: self ? 'name' : undefined, hint: 'Ca în buletin' },
  { key: `${who}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: `${who}_cnp` },
  { key: `${who}_idSeries`, label: 'Seria buletinului', w: 3, req: true, pdf: `${who}_id_series`, hint: 'Ex.: KZ' },
  { key: `${who}_idNumber`, label: 'Numărul buletinului', w: 3, req: true, pdf: `${who}_id_number`, hint: 'Ex.: 123456' },
  { key: `${who}_phone`, label: 'Telefon', w: 3, check: 'phone', tel: true, pdf: `${who}_phone`, auto: self ? 'tel' : undefined },
  { key: `${who}_email`, label: 'E-mail', w: 3, check: 'email', pdf: `${who}_email`, auto: self ? 'email' : undefined, req: self ? (d) => d.emailOnly === 'yes' : undefined },
];
/** The shared address, plus the floor and postcode this form has. In Bucharest the city is not asked again. */
const createAddressQuestions = (who: string, applies: When, self: boolean): Field[] => {
  const getPlaceKey = (part: string) => `${who}_${part}`;
  const isInBucharestCounty: When = (d) => /^bucure[sșş]ti$/i.test(String(d[getPlaceKey('county')] ?? '').trim());
  const fields = createAddressFields(who, Object.fromEntries(['county', 'city', 'sector', 'street', 'number', 'building', 'entrance', 'apartment'].map((p) => [p, getPlaceKey(p)])), self)
    .map((f): Field => {
      if (f.key === getPlaceKey('city')) return { ...f, derive: { when: combineConditions(applies, isInBucharestCounty), get: () => 'București' } };
      if (f.key === getPlaceKey('street')) return { ...f, req: false, hint: 'Lăsați gol dacă localitatea nu are străzi.' };
      return f;
    });
  const apartment = requireValue(fields.pop(), 'the apartment, last of the address fields');
  return showOnlyWhen(applies, [...fields, { key: getPlaceKey('floor'), label: 'Etaj', w: 2, pdf: getPlaceKey('floor') }, apartment,
    { key: getPlaceKey('postcode'), label: 'Cod poștal', w: 4, numeric: true, pdf: getPlaceKey('postcode'), auto: self ? 'postal-code' : undefined }]);
};
const createCoownerStep = (n: number): Step => {
  const who = `owner${n}`;
  const applies = hasOwner(n);
  const hasSameAddress: When = (d) => applies(d) && d[`${who}_sameAddress`] === 'yes';
  const livesElsewhere: When = (d) => applies(d) && d[`${who}_sameAddress`] === 'no';
  return {
    group: 'Proprietarii', title: n === 2 ? 'Cine este celălalt proprietar?' : 'Cine este al treilea proprietar?', show: applies,
    sections: [
      { fields: showOnlyWhen(applies, [
        ...createIdentityFields(who, false),
        { key: `${who}_sameAddress`, type: 'choice', label: 'Are în buletin aceeași adresă ca dvs.?', req: true, options: [createOption('yes', 'Da'), createOption('no', 'Nu')] },
      ]) },
      { title: 'Adresa din buletin', fields: mirrorFieldsFrom(hasSameAddress, 'owner1', /^owner\d/, createAddressQuestions(who, livesElsewhere, false)) },
      { fields: [createTickedField(`${who}_natural`, 'Contribuabilul PF', `${who}_natural_person`, applies)] },
    ],
  };
};

// ---- Attached papers. The paper has four lines for them.

const PAPERS = [
  createOption('acquisition', 'Actul prin care l-ați obținut', undefined, 'Contract de vânzare-cumpărare, factură sau contract de leasing'),
  createOption('ids', 'Cărțile de identitate ale proprietarilor'),
  createOption('vehicleBook', 'Cartea de identitate a vehiculului'),
  createOption('registration', 'Certificatul de înmatriculare (talonul)'),
  createOption('marriage', 'Certificatul de căsătorie'),
  createOption('taxClearance', 'Certificatul de atestare fiscală'),
];
const PAPERS_ON_PAPER: Record<string, string> = {
  acquisition: 'Actul de dobândire', ids: 'Cărțile de identitate ale proprietarilor', vehicleBook: 'Cartea de identitate a vehiculului',
  registration: 'Certificatul de înmatriculare', marriage: 'Certificatul de căsătorie', taxClearance: 'Certificatul de atestare fiscală',
};
const createAttachmentField = (line: number): Field => createWrittenField(`attachment${line}`, 'Anexez', `attachment${line}`, (d) => {
  const chosen = PAPERS.filter((p) => has(d, 'papers', p.value)).map((p) => PAPERS_ON_PAPER[p.value]);
  return chosen.filter((_, i) => i % 4 === line - 1).join(', ') || null; // more than four: two on a line
});

const hasExemption: When = (d) => d.exempt === 'yes';
const getToday = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};

const form: Form = {
  prepare: ['Buletinul', 'Cartea de identitate și talonul vehiculului', 'Actul de cumpărare', 'Dacă aveți vehiculul împreună cu altcineva: și buletinul acelei persoane'],
  fileName: (d) => `impozit-auto-${d.owner1_name || 'declaratie'}`,
  defaults: () => ({}),
  unused: [
    'registration_number', 'registration_date', 'tax_role_number', 'vehicle_register_number', 'vehicle_register_date', // filled in by the tax office
    'owner1_fax', 'owner2_fax', 'owner3_fax', // hardly anyone has one
  ],
  steps: [
    ...createVehicleSteps(1),
    ...createVehicleSteps(2),
    {
      group: 'Proprietarii', title: 'Cine sunteți?',
      sections: [{ fields: [
        ...createIdentityFields('owner1', true),
        { key: 'coowners', type: 'choice', label: 'Mai are cineva vehiculul împreună cu dvs.?', req: true, hint: 'De exemplu soțul sau soția.', options: [createOption('0', 'Nu'), createOption('1', 'Încă o persoană'), createOption('2', 'Încă două')] },
        createTickedField('owner1_natural', 'Contribuabilul PF', 'owner1_natural_person', (d) => Boolean(d.owner1_name)),
        createTickedField('natural', 'Persoane fizice', 'natural_person', (d) => Boolean(d.owner1_name)),
      ] }],
    },
    { group: 'Proprietarii', title: 'Unde locuiți?', intro: 'Adresa din buletin.', sections: [{ fields: createAddressQuestions('owner1', isAlwaysTrue, true) }] },
    createCoownerStep(2),
    createCoownerStep(3),
    {
      group: 'Ultimele întrebări', title: 'Mai avem trei întrebări',
      sections: [{ fields: [
        { key: 'exempt', type: 'choice', label: 'Aveți dreptul la scutire sau reducere de impozit pentru vehicul?', req: true, options: [createOption('no', 'Nu'), createOption('yes', 'Da')] },
        { key: 'exemptionCapacity', label: 'În ce calitate?', req: true, show: hasExemption, pdf: 'exemption_capacity', hint: 'Pe scurt: locul de pe formular este mic.' },
        { key: 'exemptionDocuments', label: 'Cu ce documente dovediți?', req: true, show: hasExemption, pdf: 'exemption_documents', hint: 'Atașați-le la declarație.' },
        { key: 'emailOnly', type: 'choice', label: 'Sunteți de acord să primiți actele de la SPIT doar pe e-mail?', req: true, hint: 'Pe formular: „actele administrative fiscale să-mi fie comunicate exclusiv la adresa de poștă electronică”.', options: [createOption('yes', 'Da', 'email_only'), createOption('no', 'Nu')] },
        { key: 'papers', type: 'multi', label: 'Ce documente atașați?', hint: 'Le trecem pe declarație. Lista completă cerută de SPIT este pe pagina următoare.', req: true, options: PAPERS },
        createAttachmentField(1), createAttachmentField(2), createAttachmentField(3), createAttachmentField(4),
        ...allTables,
        createVehicleField('hybridCo2', 'Emisii CO₂', 'hybrid_co2', 'hybrid', 'co2', 'g/km'),
        createVehicleField('electricPower', 'Puterea motorului', 'electric_power', 'electric', 'kilowatts', 'kW'),
      ] }],
    },
    {
      group: 'Gata', title: 'Descărcați declarația', final: true,
      sections: [{ title: 'Ultimul detaliu', fields: [
        { key: 'signingToday', type: 'quick', label: 'Semnez astăzi', set: () => ({ signingDate: getToday() }) },
        { key: 'signingDate', label: 'Data semnării', type: 'date', long: true, req: true, pdf: 'signing_date' },
        createWrittenField('signerName', 'Subsemnatul', 'signer_name', (d) => d.owner1_name),
      ] }],
    },
  ],
  after: () => [
    'Tipăriți declarația și semnați-o la pagina 4, lângă nume.',
    'Certificați copiile atașate: scrieți pe ele „Conform cu originalul” și semnați.',
    'Depuneți-o la Serviciul Public de Impozite și Taxe (SPIT) Constanța, împreună cu documentele de mai jos.',
    'Lăsați goale tabelul de pe prima pagină și „Secțiune rezervată organului fiscal”.',
  ],
  attachments: (d) => [
    'Actul prin care ați obținut vehiculul, în original și copie. Pentru contractul tipizat ITL-054: 2 copii',
    'Cărțile de identitate ale proprietarilor',
    'Certificatul de căsătorie, dacă este cazul',
    'Cartea de identitate și certificatul de înmatriculare (talonul) ale vehiculului',
    'Certificatul de atestare fiscală al vânzătorului, în copie. Nu este necesar dacă ați folosit contractul tipizat ITL-054',
    'Certificatul dvs. de atestare fiscală, eliberat pentru cumpărarea unui vehicul',
    'Pentru leasing: procesul-verbal de predare-primire a vehiculului',
    ...(hasExemption(d) ? ['Documentele care dovedesc scutirea sau reducerea'] : []),
    'Dacă depune altcineva declarația: împuternicirea și cartea sa de identitate',
  ],
};

export default form;

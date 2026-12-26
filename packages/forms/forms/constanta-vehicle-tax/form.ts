// Constanța: declaring a vehicle for the local vehicle tax, for natural persons.
// Source: https://www.spit-ct.ro/documente-declarare-persoane-fizice/
// (ITL-005_2026-Declaratie-fiscala-pentru-stabilirea-impozitului_taxei-pe-mijloacele-de-transport.pdf), which also lists the papers to bring.
//
// The paper has a table per category, with room for 50 vehicles. We ask for one or two, and work out the table from the engine capacity.
// Not supported, so left out of layout.json: motorcycles (they fit in more than one table), tractors, buses, vehicles that are only
// registered by the city, more than two vehicles of a kind, and the block for companies.

import { createAddressFields, isAlwaysTrue, combineConditions, hasChosen, mirrorFieldsFrom, showOnlyWhen, createOption } from '@formulare/engine/kit';
import { parseAmount } from '@formulare/engine/amounts';
import type { Data, Field, Form, Section, Step, When } from '@formulare/engine/types';

// ---- Vehicles

const VEHICLES = [1, 2] as const;

/** Upper limit of the engine capacity, in cm³, of each table for cars. */
const CAR_TABLES: [string, number][] = [['car1600', 1600], ['car2000', 2000], ['car2600', 2600], ['car3000', 3000], ['carOver3000', Infinity]];
const vehicleTableCells = [...CAR_TABLES.map(([table]) => table), 'van', 'trailer'].flatMap((table) => VEHICLES.flatMap((rowNumber) => createTableRowFields(table, rowNumber)));

// ---- Attached papers. The paper has four lines for them.

const PAPER_OPTIONS = [
  createOption('acquisition', 'Actul prin care l-ați obținut', undefined, 'Contract de vânzare-cumpărare, factură sau contract de leasing'),
  createOption('ids', 'Cărțile de identitate ale proprietarilor'),
  createOption('vehicleBook', 'Cartea de identitate a vehiculului'),
  createOption('registration', 'Certificatul de înmatriculare (talonul)'),
  createOption('marriage', 'Certificatul de căsătorie'),
  createOption('taxClearance', 'Certificatul de atestare fiscală'),
];
const PAPER_NAMES_ON_FORM: Record<string, string> = {
  acquisition: 'Actul de dobândire', ids: 'Cărțile de identitate ale proprietarilor', vehicleBook: 'Cartea de identitate a vehiculului',
  registration: 'Certificatul de înmatriculare', marriage: 'Certificatul de căsătorie', taxClearance: 'Certificatul de atestare fiscală',
};

const hasExemption: When = (answers) => answers.exempt === 'yes';

const form: Form = {
  prepare: ['Buletinul', 'Cartea de identitate și talonul vehiculului', 'Actul de cumpărare', 'Dacă aveți vehiculul împreună cu altcineva: și buletinul acelei persoane'],
  fileName: (answers) => `impozit-auto-${answers.owner1_name || 'declaratie'}`,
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
        createTickedField('owner1_natural', 'Contribuabilul PF', 'owner1_natural_person', (answers) => Boolean(answers.owner1_name)),
        createTickedField('natural', 'Persoane fizice', 'natural_person', (answers) => Boolean(answers.owner1_name)),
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
        { key: 'papers', type: 'multi', label: 'Ce documente atașați?', hint: 'Le trecem pe declarație. Lista completă cerută de SPIT este pe pagina următoare.', req: true, options: PAPER_OPTIONS },
        createAttachmentField(1), createAttachmentField(2), createAttachmentField(3), createAttachmentField(4),
        ...vehicleTableCells,
        createVehicleSummaryField('hybridCo2', 'Emisii CO₂', 'hybrid_co2', 'hybrid', 'co2', 'g/km'),
        createVehicleSummaryField('electricPower', 'Puterea motorului', 'electric_power', 'electric', 'kilowatts', 'kW'),
      ] }],
    },
    {
      group: 'Gata', title: 'Descărcați declarația', final: true,
      sections: [{ title: 'Ultimul detaliu', fields: [
        { key: 'signingToday', type: 'quick', label: 'Semnez astăzi', set: () => ({ signingDate: getTodayDate() }) },
        { key: 'signingDate', label: 'Data semnării', type: 'date', long: true, req: true, pdf: 'signing_date' },
        createWrittenField('signerName', 'Subsemnatul', 'signer_name', (answers) => answers.owner1_name),
      ] }],
    },
  ],
  after: () => [
    'Tipăriți declarația și semnați-o la pagina 4, lângă nume.',
    'Certificați copiile atașate: scrieți pe ele „Conform cu originalul” și semnați.',
    'Depuneți-o la Serviciul Public de Impozite și Taxe (SPIT) Constanța, împreună cu documentele de mai jos.',
    'Lăsați goale tabelul de pe prima pagină și „Secțiune rezervată organului fiscal”.',
  ],
  attachments: (answers) => [
    'Actul prin care ați obținut vehiculul, în original și copie. Pentru contractul tipizat ITL-054: 2 copii',
    'Cărțile de identitate ale proprietarilor',
    'Certificatul de căsătorie, dacă este cazul',
    'Cartea de identitate și certificatul de înmatriculare (talonul) ale vehiculului',
    'Certificatul de atestare fiscală al vânzătorului, în copie. Nu este necesar dacă ați folosit contractul tipizat ITL-054',
    'Certificatul dvs. de atestare fiscală, eliberat pentru cumpărarea unui vehicul',
    'Pentru leasing: procesul-verbal de predare-primire a vehiculului',
    ...(hasExemption(answers) ? ['Documentele care dovedesc scutirea sau reducerea'] : []),
    'Dacă depune altcineva declarația: împuternicirea și cartea sa de identitate',
  ],
};

export default form;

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
 * A box that is only ticked on paper, never asked.
 */
function createTickedField(
  /** The key of the answer. */
  key: string,
  /** What the box is, for the summary. */
  label: string,
  /** Where the tick goes on the PDF. */
  pdf: string,
  /** When the box is ticked. */
  when: When,
): Field {
  return { key, label, type: 'choice', options: [createOption('yes', 'Da', pdf)], derive: { when: isAlwaysTrue, get: (answers) => (when(answers) ? 'yes' : undefined) } };
}

// ---- Helpers for the vehicle tables

/**
 * A condition that holds when the vehicle is declared. The first one always is.
 */
function isVehicleDeclared(
  /** Which vehicle, 1 or 2. */
  vehicleNumber: number,
): When {
  return (answers) => vehicleNumber === 1 || Boolean(answers.second);
}

/**
 * A condition that holds when the vehicle is one of the given kinds.
 */
function isVehicleKind(
  /** Which vehicle, 1 or 2. */
  vehicleNumber: number,
  /** The kinds to look for, such as "car". */
  ...vehicleKinds: string[]
): When {
  return (answers) => vehicleKinds.includes(answers[`vehicle${vehicleNumber}_kind`]);
}

/**
 * A condition that holds when the vehicle has an engine.
 */
function hasEngine(
  /** Which vehicle, 1 or 2. */
  vehicleNumber: number,
): When {
  return isVehicleKind(vehicleNumber, 'car', 'van');
}

/**
 * A condition that holds when the vehicle has an engine that runs on the given power.
 */
function isPoweredBy(
  /** Which vehicle, 1 or 2. */
  vehicleNumber: number,
  /** "fuel", "hybrid" or "electric". */
  power: string,
): When {
  return (answers) => hasEngine(vehicleNumber)(answers) && answers[`vehicle${vehicleNumber}_power`] === power;
}

/**
 * Gives the table of the paper the vehicle goes in, or undefined while that is not known yet.
 */
function getVehicleTable(
  /** The user's answers. */
  answers: Data,
  /** Which vehicle, 1 or 2. */
  vehicleNumber: number,
): string | undefined {
  if (!isVehicleDeclared(vehicleNumber)(answers)) return undefined;
  const vehicleKind = answers[`vehicle${vehicleNumber}_kind`];
  if (vehicleKind !== 'car') return vehicleKind;
  if (isPoweredBy(vehicleNumber, 'electric')(answers)) return 'car1600'; // no engine capacity, so within "up to 1600 cm³"
  const capacity = parseAmount(String(answers[`vehicle${vehicleNumber}_capacity`] ?? ''));
  return capacity === undefined ? undefined : CAR_TABLES.find(([, maxCapacity]) => capacity <= maxCapacity)![0];
}

/**
 * Gives the vehicle on a row of a table, if any.
 */
function getVehicleAtRow(
  /** The user's answers. */
  answers: Data,
  /** The table of the paper. */
  table: string,
  /** The row of the table, from 1. */
  rowNumber: number,
): number | undefined {
  return VEHICLES.filter((vehicleNumber) => getVehicleTable(answers, vehicleNumber) === table)[rowNumber - 1];
}

/**
 * Turns a YYYY-MM-DD date into DD.MM.YYYY, or gives undefined for anything else.
 */
function formatDate(
  /** The date as the date field stores it. */
  isoDate = '',
): string | undefined {
  return /^\d{4}-\d\d-\d\d$/.test(isoDate) ? isoDate.split('-').reverse().join('.') : undefined;
}

/**
 * One cell of a vehicle table, filled in from the answers about the vehicle on that row.
 */
function createTableCell(
  /** The table of the paper. */
  table: string,
  /** The row of the table, from 1. */
  rowNumber: number,
  /** The column, as named in layout.json. */
  column: string,
  /** The answer about the vehicle that goes in the cell, without the `vehicleN_` prefix. */
  answerName: string,
  /** When, for a given vehicle, the cell is filled in. */
  isFilledFor: (vehicleNumber: number) => When = () => isAlwaysTrue,
): Field {
  return createWrittenField(`${table}_${rowNumber}_${column}`, column, `${table}_${rowNumber}_${column}`, (answers) => {
    const vehicleNumber = getVehicleAtRow(answers, table, rowNumber);
    if (!vehicleNumber || !isFilledFor(vehicleNumber)(answers)) return undefined;
    const cellValue = answers[`vehicle${vehicleNumber}_${answerName}`];
    return answerName === 'acquiredOn' ? formatDate(cellValue) : cellValue;
  });
}

/**
 * The cells of one row of a vehicle table.
 */
function createTableRowFields(
  /** The table of the paper. */
  table: string,
  /** The row of the table, from 1. */
  rowNumber: number,
): Field[] {
  const sharedCells = [createTableCell(table, rowNumber, 'make', 'make'), createTableCell(table, rowNumber, 'acquired_on', 'acquiredOn'), createTableCell(table, rowNumber, 'chassis', 'chassis'), createTableCell(table, rowNumber, 'year', 'year')];
  if (table === 'trailer') return [...sharedCells, createTableCell(table, rowNumber, 'total_mass', 'mass')];
  const isBurningFuel = (vehicleNumber: number): When => (answers) => !isPoweredBy(vehicleNumber, 'electric')(answers);
  return [...sharedCells, createTableCell(table, rowNumber, 'engine', 'engine'), createTableCell(table, rowNumber, 'capacity', 'capacity', isBurningFuel), createTableCell(table, rowNumber, 'emissions', 'emissions', isBurningFuel)];
}

/**
 * One line for all vehicles of a kind, naming the vehicle because the paper doesn't say which one it is about.
 */
function createVehicleSummaryField(
  /** The key of the answer. */
  key: string,
  /** What the line is, for the summary. */
  label: string,
  /** Where it goes on the PDF. */
  pdf: string,
  /** The power of the vehicles the line is about. */
  power: string,
  /** The answer about each vehicle, without the `vehicleN_` prefix. */
  answerName: string,
  /** The unit written after the answer, such as "kW". */
  unit: string,
): Field {
  return createWrittenField(key, label, pdf, (answers) => VEHICLES
    .filter((vehicleNumber) => isVehicleDeclared(vehicleNumber)(answers) && isPoweredBy(vehicleNumber, power)(answers) && answers[`vehicle${vehicleNumber}_${answerName}`])
    .map((vehicleNumber) => `${answers[`vehicle${vehicleNumber}_make`] ?? ''}: ${answers[`vehicle${vehicleNumber}_${answerName}`]} ${unit}`.replace(/^: /, '')).join('; ') || undefined);
}

/**
 * The two screens about one vehicle.
 */
function createVehicleSteps(
  /** Which vehicle, 1 or 2. */
  vehicleNumber: number,
): Step[] {
  const isDeclared = isVehicleDeclared(vehicleNumber);
  const getVehicleKey = (name: string) => `vehicle${vehicleNumber}_${name}`;
  const stepGroup = vehicleNumber === 1 ? 'Vehiculul' : 'Al doilea vehicul';
  return [
    {
      group: stepGroup, title: vehicleNumber === 1 ? 'Ce vehicul ați cumpărat?' : 'Care este al doilea vehicul?', show: isDeclared,
      sections: [{ fields: showOnlyWhen(isDeclared, [
        { key: getVehicleKey('kind'), type: 'choice', label: 'Ce fel de vehicul este?', req: true, hint: 'Pentru motociclete, tractoare, microbuze sau vehicule înregistrate la primărie, cereți formularul pe hârtie la SPIT.', options: [
          createOption('car', 'Mașină', undefined, 'Pe formular: „autoturism”'),
          createOption('van', 'Autoutilitară sau alt vehicul', undefined, 'Cu masa totală maximă autorizată de cel mult 12 tone'),
          createOption('trailer', 'Remorcă, semiremorcă sau rulotă'),
        ] },
        { key: getVehicleKey('power'), type: 'choice', label: 'Cu ce merge?', req: true, show: hasEngine(vehicleNumber), options: [createOption('fuel', 'Benzină, motorină sau GPL'), createOption('hybrid', 'Hibrid'), createOption('electric', 'Doar electric')] },
        { key: getVehicleKey('make'), label: 'Marca și tipul', w: 3, req: true, hint: 'Ex.: Dacia Logan' },
        { key: getVehicleKey('acquiredOn'), label: 'Data la care l-ați cumpărat', type: 'date', w: 3, req: true },
      ]) }],
    },
    {
      group: stepGroup, title: 'Ce scrie în actele vehiculului?', intro: 'Găsiți datele în cartea de identitate a vehiculului.', show: isDeclared,
      sections: [
        { fields: showOnlyWhen(isDeclared, [
          { key: getVehicleKey('chassis'), label: 'Seria de șasiu', req: true, hint: 'Se mai numește număr de identificare sau VIN. De obicei are 17 caractere.' },
          { key: getVehicleKey('engine'), label: 'Seria motorului', w: 3, show: hasEngine(vehicleNumber) },
          { key: getVehicleKey('capacity'), label: 'Capacitatea cilindrică (cm³)', w: 3, req: true, check: 'number', numeric: true, show: (answers) => isPoweredBy(vehicleNumber, 'fuel')(answers) || isPoweredBy(vehicleNumber, 'hybrid')(answers), hint: 'Ex.: 1461' },
          { key: getVehicleKey('mass'), label: 'Masa totală', w: 3, req: true, show: isVehicleKind(vehicleNumber, 'trailer'), hint: 'Cu unitatea de măsură. Ex.: 750 kg' },
          { key: getVehicleKey('year'), label: 'Anul fabricației', w: 3, req: true, check: 'number', numeric: true },
          { key: getVehicleKey('emissions'), label: 'Norma de poluare', type: 'select', w: 3, req: true, show: (answers) => isPoweredBy(vehicleNumber, 'fuel')(answers) || isPoweredBy(vehicleNumber, 'hybrid')(answers),
            options: [createOption('Non-Euro', 'Non-Euro'), ...['0', '1', '2', '3', '4', '5', '6'].map((euroNorm) => createOption(`E${euroNorm}`, `Euro ${euroNorm}`))] },
          { key: getVehicleKey('co2'), label: 'Emisiile de CO₂ (g/km)', w: 3, req: true, check: 'number', numeric: true, show: isPoweredBy(vehicleNumber, 'hybrid') },
          { key: getVehicleKey('kilowatts'), label: 'Puterea motorului (kW)', w: 3, req: true, check: 'number', numeric: true, show: isPoweredBy(vehicleNumber, 'electric') },
        ]) },
        ...(vehicleNumber === 1 ? [{ fields: [{ key: 'second', type: 'check', label: 'Declar și al doilea vehicul' }] } as Section] : []),
      ],
    },
  ];
}

// ---- Owners

/**
 * A condition that holds when the vehicle has that many owners. The first one is the user.
 */
function hasOwner(
  /** Which owner, from 1. */
  ownerNumber: number,
): When {
  return (answers) => ownerNumber === 1 || Number(answers.coowners ?? 0) >= ownerNumber - 1;
}

/**
 * The name, CNP, identity card and contact of an owner.
 */
function createIdentityFields(
  /** The prefix of the owner's keys, such as "owner1". */
  ownerKey: string,
  /** Whether the owner is the user, so the browser may fill in the answers. */
  isUser: boolean,
): Field[] {
  return [
    { key: `${ownerKey}_name`, label: 'Numele și prenumele', req: true, pdf: `${ownerKey}_name`, auto: isUser ? 'name' : undefined, hint: 'Ca în buletin' },
    { key: `${ownerKey}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: `${ownerKey}_cnp` },
    { key: `${ownerKey}_idSeries`, label: 'Seria buletinului', w: 3, req: true, pdf: `${ownerKey}_id_series`, hint: 'Ex.: KZ' },
    { key: `${ownerKey}_idNumber`, label: 'Numărul buletinului', w: 3, req: true, pdf: `${ownerKey}_id_number`, hint: 'Ex.: 123456' },
    { key: `${ownerKey}_phone`, label: 'Telefon', w: 3, check: 'phone', tel: true, pdf: `${ownerKey}_phone`, auto: isUser ? 'tel' : undefined },
    { key: `${ownerKey}_email`, label: 'E-mail', w: 3, check: 'email', pdf: `${ownerKey}_email`, auto: isUser ? 'email' : undefined, req: isUser ? (answers) => answers.emailOnly === 'yes' : undefined },
  ];
}

/**
 * The shared address, plus the floor and postcode this form has. In Bucharest the city is not asked again.
 */
function createAddressQuestions(
  /** The prefix of the address keys, which is also the prefix of the PDF names. */
  addressKey: string,
  /** When the address is asked at all. */
  isAsked: When,
  /** Whether it is the user's own address, so the browser may fill it in. */
  isUser: boolean,
): Field[] {
  const getAddressKey = (part: string) => `${addressKey}_${part}`;
  const isInBucharestCounty: When = (answers) => /^bucure[sșş]ti$/i.test(String(answers[getAddressKey('county')] ?? '').trim());
  const addressFields = createAddressFields(addressKey, Object.fromEntries(['county', 'city', 'sector', 'street', 'number', 'building', 'entrance', 'apartment'].map((part) => [part, getAddressKey(part)])), isUser)
    .map((field): Field => {
      if (field.key === getAddressKey('city')) return { ...field, derive: { when: combineConditions(isAsked, isInBucharestCounty), get: () => 'București' } };
      if (field.key === getAddressKey('street')) return { ...field, req: false, hint: 'Lăsați gol dacă localitatea nu are străzi.' };
      return field;
    });
  const apartmentField = addressFields.pop()!;
  return showOnlyWhen(isAsked, [...addressFields, { key: getAddressKey('floor'), label: 'Etaj', w: 2, pdf: getAddressKey('floor') }, apartmentField,
    { key: getAddressKey('postcode'), label: 'Cod poștal', w: 4, numeric: true, pdf: getAddressKey('postcode'), auto: isUser ? 'postal-code' : undefined }]);
}

/**
 * The screen about another owner of the vehicle.
 */
function createCoownerStep(
  /** Which owner, 2 or 3. */
  ownerNumber: number,
): Step {
  const ownerKey = `owner${ownerNumber}`;
  const isAsked = hasOwner(ownerNumber);
  const hasSameAddress: When = (answers) => isAsked(answers) && answers[`${ownerKey}_sameAddress`] === 'yes';
  const isLivingElsewhere: When = (answers) => isAsked(answers) && answers[`${ownerKey}_sameAddress`] === 'no';
  return {
    group: 'Proprietarii', title: ownerNumber === 2 ? 'Cine este celălalt proprietar?' : 'Cine este al treilea proprietar?', show: isAsked,
    sections: [
      { fields: showOnlyWhen(isAsked, [
        ...createIdentityFields(ownerKey, false),
        { key: `${ownerKey}_sameAddress`, type: 'choice', label: 'Are în buletin aceeași adresă ca dvs.?', req: true, options: [createOption('yes', 'Da'), createOption('no', 'Nu')] },
      ]) },
      { title: 'Adresa din buletin', fields: mirrorFieldsFrom(hasSameAddress, 'owner1', /^owner\d/, createAddressQuestions(ownerKey, isLivingElsewhere, false)) },
      { fields: [createTickedField(`${ownerKey}_natural`, 'Contribuabilul PF', `${ownerKey}_natural_person`, isAsked)] },
    ],
  };
}

// ---- Helpers for the attached papers

/**
 * One of the four lines for attached papers. With more than four papers, two share a line.
 */
function createAttachmentField(
  /** The line on the paper, from 1 to 4. */
  lineNumber: number,
): Field {
  return createWrittenField(`attachment${lineNumber}`, 'Anexez', `attachment${lineNumber}`, (answers) => {
    const chosenPaperNames = PAPER_OPTIONS.filter((paperOption) => hasChosen(answers, 'papers', paperOption.value)).map((paperOption) => PAPER_NAMES_ON_FORM[paperOption.value]);
    return chosenPaperNames.filter((_, paperIndex) => paperIndex % 4 === lineNumber - 1).join(', ') || undefined; // more than four: two on a line
  });
}

/**
 * Gives today's date as YYYY-MM-DD.
 */
function getTodayDate(): string {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((datePart) => String(datePart).padStart(2, '0')).join('-');
}

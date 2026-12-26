// Building blocks shared by all forms. Nothing here knows about a particular PDF.
import type { Data, Field, Option, When } from './types';

/**
 * One choice of a question.
 */
export function createOption(
  /** What is saved in the answers. */
  value: string,
  /** What the user reads. */
  label: string,
  /** The name of the tick box in layout.json, if ticking it is how the paper records the answer. */
  pdf?: string,
  /** A line of help under the label. */
  hint?: string,
): Option {
  return { value, label, hint, pdf };
}

/**
 * The choices "Nu" and "Da", with values `no` and `yes`.
 */
export function createNoYesOptions(
  /** The tick box in layout.json for "No". */
  noTickBox?: string,
  /** The tick box in layout.json for "Yes". */
  yesTickBox?: string,
): Option[] {
  return [createOption('no', 'Nu', noTickBox), createOption('yes', 'Da', yesTickBox)];
}

// ---- Conditions

export const isAlwaysTrue: When = () => true;
/**
 * Joins conditions into one that holds only when all of them hold.
 */
export function combineConditions(
  /** The conditions that must all hold. */
  ...conditions: When[]
): When {
  return (answers) => conditions.every((condition) => condition(answers));
}

/**
 * Whether the user ticked an option in a question with several choices.
 */
export function hasChosen(
  /** The user's answers. */
  answers: Data,
  /** The key of the question with several choices. */
  key: string,
  /** The value of the option. */
  value: string,
): boolean {
  return (answers[key] ?? []).includes(value);
}

/**
 * Asks a list of fields only when a condition holds, on top of each field's own `show`.
 */
export function showOnlyWhen(
  /** When the fields are asked. */
  when: When,
  /** The fields to ask. */
  fields: Field[],
): Field[] {
  return fields.map((field): Field => ({ ...field, show: field.show ? combineConditions(when, field.show) : when }));
}

/**
 * Takes the answers of a list of fields from other questions when a condition holds, for example "same address as the applicant".
 */
export function mirrorFieldsFrom(
  /** When the answers are taken from the other questions. */
  when: When,
  /** What replaces `ownKeyPattern` in each key to get the key of the question to copy. */
  sourceKeyPart: string,
  /** The part of each key that differs from the question to copy. */
  ownKeyPattern: RegExp,
  /** The fields that copy their answers. */
  fields: Field[],
): Field[] {
  return fields.map((field) => ({ ...field, mirror: { when, key: field.key.replace(ownKeyPattern, sourceKeyPart) } }));
}

/**
 * A No/Yes pair on paper that we ask as one tick in a checklist. No tick on paper until the list is answered.
 */
export function createFieldFromList(
  /** The key of the No/Yes field. */
  key: string,
  /** The question, as the paper prints it. */
  label: string,
  /** The key of the checklist that asks it. */
  listKey: string,
  /** The value of the option in the checklist. */
  itemValue: string,
  /** The tick box in layout.json for "No". */
  noTickBox?: string,
  /** The tick box in layout.json for "Yes". */
  yesTickBox?: string,
  /** When the paper needs an answer at all; otherwise both boxes stay empty. */
  applies = isAlwaysTrue,
): Field {
  return {
    key, label, type: 'choice', options: createNoYesOptions(noTickBox, yesTickBox),
    derive: { when: isAlwaysTrue, get: (answers) => (applies(answers) && answers[listKey]?.length ? (hasChosen(answers, listKey, itemValue) ? 'yes' : 'no') : undefined) },
  };
}

// ---- Lists

export const ROMANIAN_IDS = [
  createOption('CI', 'CI – carte de identitate'),
  createOption('BI', 'BI – buletin de identitate'),
  createOption('CIP', 'CIP – carte de identitate provizorie'),
  createOption('P', 'P – pașaport'),
];
export const FOREIGN_IDS = [
  createOption('PST', 'PST – permis de ședere temporară'),
  createOption('PSTL', 'PSTL – permis de ședere pe termen lung'),
  createOption('DI', 'DI – document de identitate'),
  createOption('CR', 'CR – carte de rezidență'),
  createOption('CRP', 'CRP – carte de rezidență permanentă'),
];
export const BIRTH_CERTIFICATE = createOption('CN', 'CN – certificat de naștere');

export const COUNTIES = ('Alba,Arad,Argeș,Bacău,Bihor,Bistrița-Năsăud,Botoșani,Brașov,Brăila,București,Buzău,Caraș-Severin,Călărași,' +
  'Cluj,Constanța,Covasna,Dâmbovița,Dolj,Galați,Giurgiu,Gorj,Harghita,Hunedoara,Ialomița,Iași,Ilfov,Maramureș,Mehedinți,' +
  'Mureș,Neamț,Olt,Prahova,Satu Mare,Sălaj,Sibiu,Suceava,Teleorman,Timiș,Tulcea,Vaslui,Vâlcea,Vrancea').split(',');

/** Bank codes inside a Romanian IBAN. Unknown ones are simply typed by the user. */
export const BANKS: Record<string, string> = {
  BTRL: 'Banca Transilvania', RNCB: 'BCR', BRDE: 'BRD', INGB: 'ING Bank', RZBR: 'Raiffeisen Bank', BACX: 'UniCredit Bank',
  CECE: 'CEC Bank', UGBI: 'Garanti BBVA', REVO: 'Revolut Bank', BREL: 'Libra Internet Bank',
};

/**
 * The name of the bank of a Romanian IBAN, or '' when the bank code is not in `BANKS`.
 */
export function getBankFromIban(
  /** The IBAN as typed, spaces allowed. */
  iban: string,
): string {
  return BANKS[iban.replace(/\s/g, '').slice(4, 8).toUpperCase()] ?? '';
}

// ---- Addresses

/**
 * A condition that holds when an address made by `createAddressFields` is in Bucharest.
 */
export function isInBucharest(
  /** The prefix of the address keys. */
  addressKey: string,
): When {
  return (answers) => /^bucure/i.test(`${answers[`${addressKey}_county`] ?? ''}`.trim()) || /^bucure/i.test(`${answers[`${addressKey}_city`] ?? ''}`.trim());
}

type AddressPart = 'county' | 'city' | 'sector' | 'street' | 'number' | 'building' | 'entrance' | 'apartment';
/**
 * An address, in the order of the Romanian identity card. Parts without a PDF target are not asked.
 */
export function createAddressFields(
  /** The prefix of the address keys, for example `home` for `home_city`. */
  addressKey: string,
  /** Where each part of the address goes on the PDF. */
  pdf: Partial<Record<AddressPart, Field['pdf']>>,
  /** Whether it is the user's own address, so the browser may fill it in. */
  autofill = false,
): Field[] {
  return [
    { key: `${addressKey}_county`, label: 'Județul', w: 3, req: true, pdf: pdf.county, suggest: COUNTIES },
    { key: `${addressKey}_city`, label: 'Localitatea', w: 3, req: true, pdf: pdf.city },
    { key: `${addressKey}_sector`, label: 'Sectorul', w: 3, req: true, check: 'sector', numeric: true, pdf: pdf.sector, show: isInBucharest(addressKey) },
    { key: `${addressKey}_street`, label: 'Strada', w: 4, req: true, pdf: pdf.street, auto: autofill ? 'address-line1' : undefined },
    { key: `${addressKey}_number`, label: 'Nr.', w: 2, pdf: pdf.number },
    { key: `${addressKey}_building`, label: 'Bloc', w: 2, pdf: pdf.building },
    { key: `${addressKey}_entrance`, label: 'Scara', w: 2, pdf: pdf.entrance },
    { key: `${addressKey}_apartment`, label: 'Apart.', w: 2, pdf: pdf.apartment },
  ].filter((field) => field.pdf) as Field[];
}

// Building blocks shared by all forms. Nothing here knows about a particular PDF.
import { getList, getText } from './answers';
import type { Data, Field, Option, Target, When } from './types';

/** `pdf` is the name of the tick box in layout.json, if ticking it is how the paper records the answer. */
export const createOption = (value: string, label: string, pdf?: string, hint?: string): Option => ({ value, label, hint, pdf });
export const createNoYesOptions = (no?: string, yes?: string) => [createOption('no', 'Nu', no), createOption('yes', 'Da', yes)];

// ---- Conditions

export const isAlwaysTrue: When = () => true;
export const combineConditions = (...fns: When[]): When => (d) => fns.every((f) => f(d));
export const has = (d: Data, key: string, value: string) => getList(d, key).includes(value);
/**
 * Holds when a question has exactly this answer.
 * @param key the question
 * @param value the answer it must have
 */
export const is = (key: string, value: string): When => (data) => data[key] === value;
/**
 * Holds when a question has an answer that is not only spaces.
 * @param key the question
 */
export const isFilled = (key: string): When => (data) => Boolean(String(data[key] ?? '').trim());

/** Apply a common `show` and per-key mirror to a list of fields. */
export const showOnlyWhen = (when: When, fields: Field[]): Field[] => fields.map((f): Field => ({ ...f, show: f.show ? combineConditions(when, f.show) : when }));
export const mirrorFieldsFrom = (when: When, from: string, to: RegExp, fields: Field[]): Field[] =>
  fields.map((f) => ({ ...f, mirror: { when, key: f.key.replace(to, from) } }));

/** What a written field may set besides its key, place and text. */
type WrittenFieldOptions = Omit<Partial<Field>, 'key' | 'pdf' | 'derive'>;
/**
 * A field that is never asked: its text is worked out from the answers and written on the PDF.
 * @param key a key no other field of the form has
 * @param pdf where on the PDF the text goes
 * @param getText works out the text from the answers; `null` writes nothing
 * @param options anything else the field needs, such as a `label` other than the key or a `check`
 */
export const createWrittenField = (key: string, pdf: Target, getText: (data: Data) => string | null, options: WrittenFieldOptions = {}): Field =>
  ({ key, label: key, pdf, ...options, derive: { when: isAlwaysTrue, get: getText } });

/** A No/Yes pair on paper that we ask as one tick in a checklist. No tick on paper until the list is answered. */
export const createFieldFromList = (key: string, label: string, list: string, item: string, no?: string, yes?: string, applies = isAlwaysTrue): Field => ({
  key, label, type: 'choice', options: createNoYesOptions(no, yes),
  derive: { when: isAlwaysTrue, get: (d) => (applies(d) && getList(d, list).length ? (has(d, list, item) ? 'yes' : 'no') : null) },
});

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
/** The three identity papers forms that only accept Romanian papers offer, with `passport` spelled out. `ROMANIAN_IDS` has more, with the codes the national forms print. */
export const ID_TYPES = [createOption('CI', 'Carte de identitate'), createOption('BI', 'Buletin de identitate (model vechi)'), createOption('passport', 'Pașaport')];
export const BIRTH_CERTIFICATE = createOption('CN', 'CN – certificat de naștere');

export const COUNTIES = ('Alba,Arad,Argeș,Bacău,Bihor,Bistrița-Năsăud,Botoșani,Brașov,Brăila,București,Buzău,Caraș-Severin,Călărași,' +
  'Cluj,Constanța,Covasna,Dâmbovița,Dolj,Galați,Giurgiu,Gorj,Harghita,Hunedoara,Ialomița,Iași,Ilfov,Maramureș,Mehedinți,' +
  'Mureș,Neamț,Olt,Prahova,Satu Mare,Sălaj,Sibiu,Suceava,Teleorman,Timiș,Tulcea,Vaslui,Vâlcea,Vrancea').split(',');

/** Bank codes inside a Romanian IBAN. Unknown ones are simply typed by the user. */
export const BANKS: Record<string, string> = {
  BTRL: 'Banca Transilvania', RNCB: 'BCR', BRDE: 'BRD', INGB: 'ING Bank', RZBR: 'Raiffeisen Bank', BACX: 'UniCredit Bank',
  CECE: 'CEC Bank', UGBI: 'Garanti BBVA', REVO: 'Revolut Bank', BREL: 'Libra Internet Bank',
};

export const getBankFromIban = (iban: string) => BANKS[iban.replace(/\s/g, '').slice(4, 8).toUpperCase()] ?? '';

// ---- Addresses

export const isInBucharest = (k: string): When => (d) => /^bucure/i.test((getText(d, `${k}_county`) ?? '').trim()) || /^bucure/i.test((getText(d, `${k}_city`) ?? '').trim());
type AddressPart = 'county' | 'city' | 'sector' | 'street' | 'number' | 'building' | 'entrance' | 'apartment';
/** An address, in the order of the Romanian identity card. Parts without a PDF target are not asked. `autofill`: it is the user's own address. */
export const createAddressFields = (k: string, pdf: Partial<Record<AddressPart, Field['pdf']>>, autofill = false): Field[] => {
  const addressFields: Field[] = [
    { key: `${k}_county`, label: 'Județul', w: 3, req: true, pdf: pdf.county, suggest: COUNTIES },
    { key: `${k}_city`, label: 'Localitatea', w: 3, req: true, pdf: pdf.city },
    { key: `${k}_sector`, label: 'Sectorul', w: 3, req: true, check: 'sector', numeric: true, pdf: pdf.sector, show: isInBucharest(k) },
    { key: `${k}_street`, label: 'Strada', w: 4, req: true, pdf: pdf.street, auto: autofill ? 'address-line1' : undefined },
    { key: `${k}_number`, label: 'Nr.', w: 2, pdf: pdf.number },
    { key: `${k}_building`, label: 'Bloc', w: 2, pdf: pdf.building },
    { key: `${k}_entrance`, label: 'Scara', w: 2, pdf: pdf.entrance },
    { key: `${k}_apartment`, label: 'Apart.', w: 2, pdf: pdf.apartment },
  ];
  return addressFields.filter((f) => f.pdf);
};

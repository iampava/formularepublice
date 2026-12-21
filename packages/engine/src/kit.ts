// Building blocks shared by all forms. Nothing here knows about a particular PDF.
import type { Data, Field, Option, When } from './types';

/** `pdf` is the name of the tick box in layout.json, if ticking it is how the paper records the answer. */
export const opt = (value: string, label: string, pdf?: string, hint?: string): Option => ({ value, label, hint, pdf });
export const noYes = (no?: string, yes?: string) => [opt('no', 'Nu', no), opt('yes', 'Da', yes)];

// ---- Conditions

export const always: When = () => true;
export const and = (...fns: When[]): When => (d) => fns.every((f) => f(d));
export const has = (d: Data, key: string, value: string) => (d[key] ?? []).includes(value);

/** Apply a common `show` and per-key mirror to a list of fields. */
export const only = (when: When, fields: Field[]): Field[] => fields.map((f): Field => ({ ...f, show: f.show ? and(when, f.show) : when }));
export const mirrorFrom = (when: When, from: string, to: RegExp, fields: Field[]): Field[] =>
  fields.map((f) => ({ ...f, mirror: { when, key: f.key.replace(to, from) } }));

/** A No/Yes pair on paper that we ask as one tick in a checklist. No tick on paper until the list is answered. */
export const fromList = (key: string, label: string, list: string, item: string, no?: string, yes?: string, applies = always): Field => ({
  key, label, type: 'choice', options: noYes(no, yes),
  derive: { when: always, get: (d) => (applies(d) && d[list]?.length ? (has(d, list, item) ? 'yes' : 'no') : undefined) },
});

// ---- Lists

export const ROMANIAN_IDS = [
  opt('CI', 'CI – carte de identitate'),
  opt('BI', 'BI – buletin de identitate'),
  opt('CIP', 'CIP – carte de identitate provizorie'),
  opt('P', 'P – pașaport'),
];
export const FOREIGN_IDS = [
  opt('PST', 'PST – permis de ședere temporară'),
  opt('PSTL', 'PSTL – permis de ședere pe termen lung'),
  opt('DI', 'DI – document de identitate'),
  opt('CR', 'CR – carte de rezidență'),
  opt('CRP', 'CRP – carte de rezidență permanentă'),
];
export const BIRTH_CERTIFICATE = opt('CN', 'CN – certificat de naștere');

export const COUNTIES = ('Alba,Arad,Argeș,Bacău,Bihor,Bistrița-Năsăud,Botoșani,Brașov,Brăila,București,Buzău,Caraș-Severin,Călărași,' +
  'Cluj,Constanța,Covasna,Dâmbovița,Dolj,Galați,Giurgiu,Gorj,Harghita,Hunedoara,Ialomița,Iași,Ilfov,Maramureș,Mehedinți,' +
  'Mureș,Neamț,Olt,Prahova,Satu Mare,Sălaj,Sibiu,Suceava,Teleorman,Timiș,Tulcea,Vaslui,Vâlcea,Vrancea').split(',');

/** Bank codes inside a Romanian IBAN. Unknown ones are simply typed by the user. */
export const BANKS: Record<string, string> = {
  BTRL: 'Banca Transilvania', RNCB: 'BCR', BRDE: 'BRD', INGB: 'ING Bank', RZBR: 'Raiffeisen Bank', BACX: 'UniCredit Bank',
  CECE: 'CEC Bank', UGBI: 'Garanti BBVA', REVO: 'Revolut Bank', BREL: 'Libra Internet Bank',
};

export const bankFromIban = (iban: string) => BANKS[iban.replace(/\s/g, '').slice(4, 8).toUpperCase()] ?? '';

// ---- Addresses

export const inBucharest = (k: string): When => (d) => /^bucure/i.test(`${d[`${k}_county`] ?? ''}`.trim()) || /^bucure/i.test(`${d[`${k}_city`] ?? ''}`.trim());
type AddressPart = 'county' | 'city' | 'sector' | 'street' | 'number' | 'building' | 'entrance' | 'apartment';
/** An address, in the order of the Romanian identity card. Parts without a PDF target are not asked. `autofill`: it is the user's own address. */
export const addressFields = (k: string, pdf: Partial<Record<AddressPart, Field['pdf']>>, autofill = false): Field[] => [
  { key: `${k}_county`, label: 'Județul', w: 3, req: true, pdf: pdf.county, suggest: COUNTIES },
  { key: `${k}_city`, label: 'Localitatea', w: 3, req: true, pdf: pdf.city },
  { key: `${k}_sector`, label: 'Sectorul', w: 3, req: true, check: 'sector', numeric: true, pdf: pdf.sector, show: inBucharest(k) },
  { key: `${k}_street`, label: 'Strada', w: 4, req: true, pdf: pdf.street, auto: autofill ? 'address-line1' : undefined },
  { key: `${k}_number`, label: 'Nr.', w: 2, pdf: pdf.number },
  { key: `${k}_building`, label: 'Bloc', w: 2, pdf: pdf.building },
  { key: `${k}_entrance`, label: 'Scara', w: 2, pdf: pdf.entrance },
  { key: `${k}_apartment`, label: 'Apart.', w: 2, pdf: pdf.apartment },
].filter((f) => f.pdf) as Field[];

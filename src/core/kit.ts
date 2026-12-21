// Building blocks shared by all forms. Nothing here knows about a particular PDF.
import type { Data, Field, Option, When } from './types';

/** `pdf` is the name of the tick box in layout.json, if ticking it is how the paper records the answer. */
export const opt = (value: string, label: string, pdf?: string, hint?: string): Option => ({ value, label, hint, pdf });
export const nuDa = (nu?: string, da?: string) => [opt('nu', 'Nu', nu), opt('da', 'Da', da)];

// ---- Conditions

export const always: When = () => true;
export const and = (...fns: When[]): When => (d) => fns.every((f) => f(d));
export const has = (d: Data, key: string, value: string) => (d[key] ?? []).includes(value);

/** Apply a common `show` and per-key mirror to a list of fields. */
export const only = (when: When, fields: Field[]): Field[] => fields.map((f): Field => ({ ...f, show: f.show ? and(when, f.show) : when }));
export const mirrorFrom = (when: When, from: string, to: RegExp, fields: Field[]): Field[] =>
  fields.map((f) => ({ ...f, mirror: { when, key: f.key.replace(to, from) } }));

/** A Nu/Da pair on paper that we ask as one tick in a checklist. No tick on paper until the list is answered. */
export const fromList = (key: string, label: string, list: string, item: string, nu?: string, da?: string, applies = always): Field => ({
  key, label, type: 'choice', options: nuDa(nu, da),
  derive: { when: always, get: (d) => (applies(d) && d[list]?.length ? (has(d, list, item) ? 'da' : 'nu') : undefined) },
});

// ---- Lists

export const ACTE_RO = [
  opt('CI', 'CI – carte de identitate'),
  opt('BI', 'BI – buletin de identitate'),
  opt('CIP', 'CIP – carte de identitate provizorie'),
  opt('P', 'P – pașaport'),
];
export const ACTE_STRAINI = [
  opt('PST', 'PST – permis de ședere temporară'),
  opt('PSTL', 'PSTL – permis de ședere pe termen lung'),
  opt('DI', 'DI – document de identitate'),
  opt('CR', 'CR – carte de rezidență'),
  opt('CRP', 'CRP – carte de rezidență permanentă'),
];
export const CERTIFICAT = opt('CN', 'CN – certificat de naștere');

export const JUDETE = ('Alba,Arad,Argeș,Bacău,Bihor,Bistrița-Năsăud,Botoșani,Brașov,Brăila,București,Buzău,Caraș-Severin,Călărași,' +
  'Cluj,Constanța,Covasna,Dâmbovița,Dolj,Galați,Giurgiu,Gorj,Harghita,Hunedoara,Ialomița,Iași,Ilfov,Maramureș,Mehedinți,' +
  'Mureș,Neamț,Olt,Prahova,Satu Mare,Sălaj,Sibiu,Suceava,Teleorman,Timiș,Tulcea,Vaslui,Vâlcea,Vrancea').split(',');

/** Bank codes inside a Romanian IBAN. Unknown ones are simply typed by the user. */
export const BANCI: Record<string, string> = {
  BTRL: 'Banca Transilvania', RNCB: 'BCR', BRDE: 'BRD', INGB: 'ING Bank', RZBR: 'Raiffeisen Bank', BACX: 'UniCredit Bank',
  CECE: 'CEC Bank', UGBI: 'Garanti BBVA', REVO: 'Revolut Bank', BREL: 'Libra Internet Bank',
};

export const bankFromIban = (iban: string) => BANCI[iban.replace(/\s/g, '').slice(4, 8).toUpperCase()] ?? '';

// ---- Addresses

export const inBucuresti = (k: string): When => (d) => /^bucure/i.test(`${d[`${k}_jud`] ?? ''}`.trim()) || /^bucure/i.test(`${d[`${k}_loc`] ?? ''}`.trim());
type AddressPart = 'jud' | 'loc' | 'sector' | 'str' | 'nr' | 'bl' | 'sc' | 'ap';
/** An address, in the order of the Romanian identity card. Parts without a PDF target are not asked. */
export const addressFields = (k: string, pdf: Partial<Record<AddressPart, Field['pdf']>>): Field[] => [
  { key: `${k}_jud`, label: 'Județul', w: 3, req: true, pdf: pdf.jud, suggest: JUDETE },
  { key: `${k}_loc`, label: 'Localitatea', w: 3, req: true, pdf: pdf.loc },
  { key: `${k}_sector`, label: 'Sectorul', w: 3, req: true, check: 'sector', numeric: true, pdf: pdf.sector, show: inBucuresti(k) },
  { key: `${k}_str`, label: 'Strada', w: 4, req: true, pdf: pdf.str, auto: 'address-line1' },
  { key: `${k}_nr`, label: 'Nr.', w: 2, pdf: pdf.nr },
  { key: `${k}_bl`, label: 'Bloc', w: 2, pdf: pdf.bl },
  { key: `${k}_sc`, label: 'Scara', w: 2, pdf: pdf.sc },
  { key: `${k}_ap`, label: 'Apart.', w: 2, pdf: pdf.ap },
].filter((f) => f.pdf) as Field[];

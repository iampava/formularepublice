import type * as validators from './validators';

export type Value = string | string[] | boolean | undefined;
/** The user's answers, by question key. Kept loose: each form has its own keys. */
export type Data = Record<string, any>;
export type When = (data: Data) => boolean;

/** A measured place on the PDF (points, origin bottom-left). Measured by packages/importer. */
export interface TextSpot { page: number; x: number; y: number; w: number; cells?: number; /** Largest text size, for low rows. */ size?: number }
export interface CheckSpot { page: number; /** Centre x, centre y, half-size of the X. */ check: [number, number, number] }
export type Layout = Record<string, TextSpot | CheckSpot>;
/** A name from layout.json, or a position for lines the template has no field for. */
export type Target = string | TextSpot;

export interface Option {
  value: string;
  label: string;
  hint?: string;
  pdf?: string;
  show?: When;
  /** In a 'multi': choosing this clears the others ("none of these"). */
  exclusive?: boolean;
}

export interface Field {
  key: string;
  label: string;
  /** Default: 'text'. 'heading' and 'note' only display their label; 'quick' is a button that runs `set`. */
  type?: 'text' | 'date' | 'select' | 'choice' | 'multi' | 'check' | 'heading' | 'note' | 'quick';
  hint?: string;
  /** Columns out of 6. */
  w?: 1 | 2 | 3 | 4 | 6;
  req?: boolean | When;
  check?: keyof typeof validators;
  show?: When;
  /** Take the answer from another question instead of asking. */
  mirror?: { when: When; key: string | ((data: Data) => string) };
  /** Work the answer out instead of asking (undefined = not known yet). */
  derive?: { when: When; get: (data: Data) => Value };
  /** Suggest answers to other, still editable questions. */
  fills?: (value: string, data: Data) => Record<string, string>;
  /** For 'quick': the answers one tap fills in. */
  set?: (data: Data) => Record<string, string>;
  /** Text that depends on the answers, for 'note'. */
  text?: (data: Data) => string;
  pdf?: Target;
  options?: Option[];
  groups?: [string, Option[]][];
  suggest?: string[];
  numeric?: boolean;
  tel?: boolean;
  /** HTML autocomplete token. Only for the user's own details, never for other people's. */
  auto?: string;
  /** Dates only: DD.MM.YYYY on a plain line instead of DDMMYY in boxes. */
  long?: boolean;
  notBefore?: string;
}

export interface Section { title?: string; fields: Field[] }
/** One screen. Consecutive steps with the same `group` are one entry in the sidebar. */
export interface Step { group: string; title: string; intro?: string; sections: Section[]; show?: When; final?: boolean }
/** meta.json: what the list of forms shows, without loading the form itself. All text is Romanian. */
export interface Meta {
  /** Page address. */
  slug: string;
  title: string;
  description: string;
  /** The kind of office that takes the form. Reuse an existing value where one fits: people filter by it. */
  institution: string;
  /** Cities whose offices use this very form. Empty: valid in the whole country. */
  cities: string[];
  /** Other words people may search for. */
  keywords: string;
  /** Which official version this is. */
  source: string;
  /** Title for search engines, about 60 characters, with the words people search for. */
  seoTitle: string;
  /** What the form is for, one or two paragraphs. Only what the form or the institution says. */
  about: string[];
  faq: { question: string; answer: string }[];
}

export interface Form {
  /** What to have at hand before starting. */
  prepare: string[];
  fileName: (data: Data) => string;
  defaults: () => Data;
  steps: Step[];
  /** Pages to keep in the download, from 0. Default: all of them. */
  pages?: (data: Data) => number[];
  /** Papers the form itself asks for. */
  attachments: (data: Data) => string[];
  /** What to do with the printed form. */
  after: (data: Data) => string[];
  /** layout.json names left blank on purpose, e.g. "filled in by the institution". */
  unused?: string[];
}

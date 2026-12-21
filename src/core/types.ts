import type * as validators from './validators';

export type Value = string | string[] | boolean | undefined;
/** The user's answers, by question key. Kept loose: each form has its own keys. */
export type Data = Record<string, any>;
export type When = (data: Data) => boolean;

/** A measured place on the PDF (points, origin bottom-left). See tools/build_layout.py. */
export interface TextSpot { page: number; x: number; y: number; w: number; cells?: number }
export interface CheckSpot { page: number; /** Centre x, centre y, half-size of the X. */ check: [number, number, number] }
export type Layout = Record<string, TextSpot | CheckSpot>;
/** A name from layout.json, or a position for lines the template has no field for. */
export type Target = string | TextSpot;

export interface Option { value: string; label: string; hint?: string; pdf?: string }

export interface Field {
  key: string;
  label: string;
  /** Default: 'text'. 'heading' and 'note' only display their label. */
  type?: 'text' | 'date' | 'select' | 'choice' | 'multi' | 'check' | 'heading' | 'note';
  hint?: string;
  /** Columns out of 6. */
  w?: 1 | 2 | 3 | 4 | 6;
  req?: boolean | When;
  check?: keyof typeof validators;
  show?: When;
  /** Take the answer from another question instead of asking. */
  mirror?: { when: When; key: string | ((data: Data) => string) };
  pdf?: Target;
  options?: Option[];
  groups?: [string, Option[]][];
  suggest?: string[];
  numeric?: boolean;
  tel?: boolean;
  /** HTML autocomplete token. */
  auto?: string;
  /** Dates only: DD.MM.YYYY on a plain line instead of DDMMYY in boxes. */
  long?: boolean;
  notBefore?: string;
}

export interface Section { code: string; title: string; fields: Field[] }
export interface Step { title: string; intro: string; sections: Section[]; final?: boolean }
export interface Form {
  id: string;
  title: string;
  fileName: (data: Data) => string;
  defaults: () => Data;
  steps: Step[];
  attachments: (data: Data) => string[];
}

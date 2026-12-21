// Pure logic over a form definition + the user's answers. No DOM, no PDF.
import type { Data, Field, Form, Step, Value } from './types';
import * as validators from './validators';

export const allFields = (form: Form) => form.steps.flatMap((s) => s.sections.flatMap((x) => x.fields));

const isMirrored = (field: Field, data: Data) => Boolean(field.mirror?.when(data));

/** Should the user be asked for this field right now? */
export const isVisible = (field: Field, data: Data): boolean => !isMirrored(field, data) && (!field.show || field.show(data));

/** The value that ends up in the PDF: hidden answers are dropped, mirrored ones are followed. */
export function resolve(form: Form, field: Field, data: Data): Value {
  if (field.mirror?.when(data)) {
    const { key } = field.mirror;
    const from = typeof key === 'function' ? key(data) : key;
    const source = allFields(form).find((f) => f.key === from);
    if (!source) throw new Error(`Întrebare necunoscută: ${from}`);
    return resolve(form, source, data);
  }
  return isVisible(field, data) ? data[field.key] : undefined;
}

const isEmpty = (v: Value) => v === undefined || v === null || v === false || String(v).trim() === '' || (Array.isArray(v) && !v.length);

export function errorFor(field: Field, data: Data): string {
  if (!isVisible(field, data)) return '';
  const v = data[field.key];
  if (isEmpty(v)) {
    const required = typeof field.req === 'function' ? field.req(data) : field.req;
    if (!required) return '';
    return field.options || field.groups ? 'Alegeți o variantă.' : 'Completați acest câmp.';
  }
  const kind = field.type === 'date' ? 'date' : field.check;
  const error = kind ? validators[kind](String(v).trim()) : '';
  if (error) return error;
  if (field.notBefore && data[field.notBefore] && v < data[field.notBefore]) {
    return 'Data de sfârșit este înaintea datei de început.';
  }
  return '';
}

export const stepErrors = (step: Step, data: Data) =>
  step.sections.flatMap((s) => s.fields).map((field) => ({ field, error: errorFor(field, data) })).filter((e) => e.error);

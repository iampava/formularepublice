// Pure logic over a form definition + the user's answers. No DOM, no PDF.
import { getText } from './answers';
import type { Data, Field, Form, Step, Value } from './types';
import { validators } from './validators';

export const getAllFields = (form: Form) => form.steps.flatMap((s) => s.sections.flatMap((x) => x.fields));

const isMirrored = (field: Field, data: Data) => Boolean(field.mirror?.when(data));

/** Should the user be asked for this field right now? */
export const isVisible = (field: Field, data: Data): boolean =>
  !isMirrored(field, data) && !field.derive?.when(data) && (!field.show || field.show(data));

export const getOptionsFor = (field: Field, data: Data) => (field.options ?? []).filter((o) => !o.show || o.show(data));

/** Sets an answer and refreshes the suggestions it feeds, unless the user has changed those. Returns new data. */
export function applyAnswer(field: Field, value: Value, data: Data): Data {
  const next: Data = { ...data, [field.key]: value };
  if (field.fills) {
    const before = field.fills(String(data[field.key] ?? ''), data);
    for (const [key, suggestion] of Object.entries(field.fills(String(value ?? ''), next))) {
      if (!data[key] || data[key] === before[key]) next[key] = suggestion;
    }
  }
  return next;
}

/** The value that ends up in the PDF: hidden answers are dropped, mirrored ones are followed. */
export function resolve(form: Form, field: Field, data: Data): Value {
  if (field.mirror?.when(data)) {
    const { key } = field.mirror;
    const from = typeof key === 'function' ? key(data) : key;
    const source = getAllFields(form).find((f) => f.key === from);
    if (!source) throw new Error(`Întrebare necunoscută: ${from}`);
    return resolve(form, source, data);
  }
  // `?? null`: getters read `Data`, which is not typed yet, so one can still hand back `undefined`.
  if (field.derive?.when(data)) return field.derive.get(data) ?? null;
  // Neither mirrored nor derived, so of `isVisible` only `show` is left: checking it alone does not work those out again.
  if (field.show && !field.show(data)) return null;
  const value = data[field.key] ?? null;
  if (!Array.isArray(value)) return value;
  const offered = getOptionsFor(field, data).map((o) => o.value);
  return value.filter((v) => offered.includes(v));
}

/** `unknown`: answers are read through `Data`, which is not typed yet, so `undefined` (never answered) and `null` can both arrive. */
const isEmpty = (v: unknown) => v == null || v === false || String(v).trim() === '' || (Array.isArray(v) && !v.length);

/**
 * Leaves out answers that do not fit their question, for example saved before the question changed from one choice to several.
 *
 * Answers to unknown questions are kept: nothing reads them.
 */
export function keepFittingAnswers(
  /** The form as it is now. */
  form: Form,
  /** Answers that may come from an older version of the form. */
  savedAnswers: Data,
): Data {
  const fieldsByKey = new Map(getAllFields(form).map((field) => [field.key, field]));
  return Object.fromEntries(Object.entries(savedAnswers).filter(([key, savedAnswer]) => {
    const field = fieldsByKey.get(key);
    return field == null || fitsField(field, savedAnswer);
  }));
}

export const isRequired = (field: Field, data: Data) => Boolean(typeof field.req === 'function' ? field.req(data) : field.req);

export function getErrorFor(field: Field, data: Data): string {
  if (!isVisible(field, data)) return '';
  let v = data[field.key];
  if (Array.isArray(v)) v = v.filter((x) => getOptionsFor(field, data).some((o) => o.value === x));
  if (isEmpty(v)) {
    if (!isRequired(field, data)) return '';
    return field.options || field.groups ? 'Alegeți o variantă.' : 'Completați acest câmp.';
  }
  const kind = field.type === 'date' ? 'date' : field.check;
  const error = kind ? validators[kind](String(v).trim()) : '';
  if (error) return error;
  const startDate = field.notBefore ? getText(data, field.notBefore) : null;
  if (startDate && typeof v === 'string' && v < startDate) {
    return 'Data de sfârșit este înaintea datei de început.';
  }
  return '';
}

export const getStepErrors = (step: Step, data: Data) =>
  step.sections.flatMap((s) => s.fields).map((field) => ({ field, error: getErrorFor(field, data) })).filter((e) => e.error);

/** Whether a saved answer has the type its question gives, for example a list for a question with several choices. */
function fitsField(
  /** The question. */
  field: Field,
  /** The answer saved for it. */
  savedAnswer: Value,
): boolean {
  switch (field.type) {
    case 'multi': return Array.isArray(savedAnswer);
    case 'check': return typeof savedAnswer === 'boolean';
    case undefined:
    case 'text':
    case 'date':
    case 'select':
    case 'choice': return typeof savedAnswer === 'string';
    case 'heading':
    case 'note':
    case 'quick': return false;
    default: {
      const unhandledType = field.type satisfies never;
      throw new Error(`Unhandled field type: ${String(unhandledType)}`);
    }
  }
}

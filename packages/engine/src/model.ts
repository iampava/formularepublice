// Pure logic over a form definition + the user's answers. No DOM, no PDF.
import { getText } from './answers';
import type { Data, Field, Form, Option, Step, Value } from './types';
import { validators } from './validators';

/**
 * Every field of a form, in the order the steps and sections ask them.
 */
export function getAllFields(
  /** The form to read. */
  form: Form,
): Field[] {
  return form.steps.flatMap((step) => step.sections.flatMap((section) => section.fields));
}

/**
 * Should the user be asked for this field right now?
 */
export function isVisible(
  /** The question. */
  field: Field,
  /** The user's answers so far. */
  data: Data,
): boolean {
  return !isMirrored(field, data) && !field.derive?.when(data) && (!field.show || field.show(data));
}

/**
 * The options of a question that are offered for the answers so far.
 */
export function getOptionsFor(
  /** The question. */
  field: Field,
  /** The user's answers so far. */
  data: Data,
): Option[] {
  return (field.options ?? []).filter((option) => !option.show || option.show(data));
}

/**
 * Sets an answer and refreshes the suggestions it feeds, unless the user has changed those. Returns new data.
 */
export function applyAnswer(
  /** The question answered. */
  field: Field,
  /** The new answer. */
  value: Value,
  /** The answers before this one. */
  data: Data,
): Data {
  const next: Data = { ...data, [field.key]: value };
  if (field.fills) {
    const before = field.fills(String(data[field.key] ?? ''), data);
    for (const [key, suggestion] of Object.entries(field.fills(String(value ?? ''), next))) {
      if (!data[key] || data[key] === before[key]) next[key] = suggestion;
    }
  }
  return next;
}

/**
 * The value that ends up in the PDF: hidden answers are dropped, mirrored ones are followed.
 */
export function resolve(
  /** The form the field belongs to, to find mirrored questions. */
  form: Form,
  /** The question. */
  field: Field,
  /** The user's answers. */
  data: Data,
): Value {
  if (field.mirror?.when(data)) {
    const { key } = field.mirror;
    const sourceKey = typeof key === 'function' ? key(data) : key;
    const source = getAllFields(form).find((candidate) => candidate.key === sourceKey);
    if (!source) throw new Error(`Întrebare necunoscută: ${sourceKey}`);
    return resolve(form, source, data);
  }
  // `?? null`: getters read `Data`, which is not typed yet, so one can still hand back `undefined`.
  if (field.derive?.when(data)) return field.derive.get(data) ?? null;
  // Neither mirrored nor derived, so of `isVisible` only `show` is left: checking it alone does not work those out again.
  if (field.show && !field.show(data)) return null;
  const value = data[field.key] ?? null;
  if (!Array.isArray(value)) return value;
  const offeredValues = getOptionsFor(field, data).map((option) => option.value);
  return value.filter((chosenValue) => offeredValues.includes(chosenValue));
}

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

/**
 * Whether the user must answer a question before moving on.
 */
export function isRequired(
  /** The question. */
  field: Field,
  /** The user's answers so far. */
  data: Data,
): boolean {
  return Boolean(typeof field.req === 'function' ? field.req(data) : field.req);
}

/**
 * The message to show under a question, or '' when its answer is fine.
 */
export function getErrorFor(
  /** The question. */
  field: Field,
  /** The user's answers so far. */
  data: Data,
): string {
  if (!isVisible(field, data)) return '';
  let answer = data[field.key];
  if (Array.isArray(answer)) answer = answer.filter((chosenValue) => getOptionsFor(field, data).some((option) => option.value === chosenValue));
  if (isEmpty(answer)) {
    if (!isRequired(field, data)) return '';
    return field.options || field.groups ? 'Alegeți o variantă.' : 'Completați acest câmp.';
  }
  const kind = field.type === 'date' ? 'date' : field.check;
  const error = kind ? validators[kind](String(answer).trim()) : '';
  if (error) return error;
  const startDate = field.notBefore ? getText(data, field.notBefore) : null;
  if (startDate && typeof answer === 'string' && answer < startDate) {
    return 'Data de sfârșit este înaintea datei de început.';
  }
  return '';
}

/**
 * The questions of a step whose answers are missing or wrong, each with its message.
 */
export function getStepErrors(
  /** The step to check. */
  step: Step,
  /** The user's answers so far. */
  data: Data,
): { field: Field; error: string }[] {
  return step.sections
    .flatMap((section) => section.fields)
    .map((field) => ({ field, error: getErrorFor(field, data) }))
    .filter((fieldError) => fieldError.error);
}

/** Whether a question takes its answer from another question right now. */
function isMirrored(
  /** The question. */
  field: Field,
  /** The user's answers so far. */
  data: Data,
): boolean {
  return Boolean(field.mirror?.when(data));
}

/** Whether an answer counts as not given. */
function isEmpty(
  /** The answer. `unknown`: answers are read through `Data`, which is not typed yet, so `undefined` (never answered) and `null` can both arrive. */
  answer: unknown,
): boolean {
  return answer == null || answer === false || String(answer).trim() === '' || (Array.isArray(answer) && !answer.length);
}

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

// The shape of a form module's default export (form.ts), checked when a form is loaded instead of trusting the import.
// The types in types.ts are derived from these, so the two cannot drift apart.
// Functions can only be checked to be functions: their arguments and results are typed here, not checked at runtime.
import { z } from 'zod';
import { textSpotSchema, writtenAsSchema } from './schemas';
import type { Data, Value, When } from './types';
import { validators } from './validators';

const whenSchema = createFunctionSchema<When>();

const validatorNameSchema = z.custom<keyof typeof validators>(
  (validatorName) => typeof validatorName === 'string' && Object.hasOwn(validators, validatorName),
  { message: 'Not the name of a validator' },
);

/** A name from layout.json, or a position for lines the template has no field for. */
export const targetSchema = z.union([z.string(), textSpotSchema]);

export const optionSchema = z.strictObject({
  value: z.string(),
  label: z.string(),
  hint: z.string().optional(),
  pdf: z.string().optional(),
  show: whenSchema.optional(),
  /** In a 'multi': choosing this clears the others ("none of these"). */
  exclusive: z.boolean().optional(),
});

/** The field types the user answers. */
export const answerTypeSchema = z.enum(['text', 'date', 'select', 'choice', 'multi', 'check']);
/** The field types that are only shown: 'heading' and 'note' display their label; 'quick' is a button that runs `set`. */
export const displayTypeSchema = z.enum(['heading', 'note', 'quick']);

export const fieldSchema = z.strictObject({
  key: z.string(),
  label: z.string(),
  /** Default: 'text'. */
  type: z.enum([...answerTypeSchema.options, ...displayTypeSchema.options]).optional(),
  hint: z.string().optional(),
  /** Columns out of 6. */
  w: z.literal([1, 2, 3, 4, 6]).optional(),
  req: z.union([z.boolean(), whenSchema]).optional(),
  check: validatorNameSchema.optional(),
  show: whenSchema.optional(),
  /** Take the answer from another question instead of asking. */
  mirror: z.strictObject({ when: whenSchema, key: z.union([z.string(), createFunctionSchema<(data: Data) => string>()]) }).optional(),
  /** Work the answer out instead of asking (`null` = not known yet). */
  derive: z.strictObject({ when: whenSchema, get: createFunctionSchema<(data: Data) => Value>() }).optional(),
  /** Suggest answers to other, still editable questions. */
  fills: createFunctionSchema<(value: string, data: Data) => Record<string, string>>().optional(),
  /** For 'quick': the answers one tap fills in. */
  set: createFunctionSchema<(data: Data) => Record<string, string>>().optional(),
  /** Text that depends on the answers, for 'note'. */
  text: createFunctionSchema<(data: Data) => string>().optional(),
  pdf: targetSchema.optional(),
  options: z.array(optionSchema).optional(),
  groups: z.array(z.tuple([z.string(), z.array(optionSchema)])).optional(),
  suggest: z.array(z.string()).optional(),
  numeric: z.boolean().optional(),
  tel: z.boolean().optional(),
  /** HTML autocomplete token. Only for the user's own details, never for other people's. */
  auto: z.string().optional(),
  /** Dates only: DD.MM.YYYY on a plain line instead of DDMMYY in boxes. */
  long: z.boolean().optional(),
  notBefore: z.string().optional(),
});

export const sectionSchema = z.strictObject({
  title: z.string().optional(),
  fields: z.array(fieldSchema),
});

/** One screen. Consecutive steps with the same `group` are one entry in the sidebar. */
export const stepSchema = z.strictObject({
  group: z.string(),
  title: z.string(),
  intro: z.string().optional(),
  sections: z.array(sectionSchema),
  show: whenSchema.optional(),
  final: z.boolean().optional(),
});

/** Something put on the paper that is not simply an answer: text worked out from the answers, or a tick no option makes. */
export const printedSchema = z.union([
  z.strictObject({ pdf: targetSchema, get: createFunctionSchema<(data: Data) => Value>(), writtenAs: writtenAsSchema.optional() }),
  z.strictObject({ tick: z.string(), when: whenSchema }),
]);

/** form.ts: the questions of a form and what to do with the answers. */
export const formSchema = z.strictObject({
  /** What to have at hand before starting. */
  prepare: z.array(z.string()),
  fileName: createFunctionSchema<(data: Data) => string>(),
  defaults: createFunctionSchema<() => Data>(),
  steps: z.array(stepSchema),
  /** Pages to keep in the download, from 0. Default: all of them. */
  pages: createFunctionSchema<(data: Data) => number[]>().optional(),
  /** Papers the form itself asks for. */
  attachments: createFunctionSchema<(data: Data) => string[]>(),
  /** What to do with the printed form. */
  after: createFunctionSchema<(data: Data) => string[]>(),
  /** What to put on the paper besides the answers themselves. */
  printed: z.array(printedSchema).optional(),
  /** layout.json names left blank on purpose, e.g. "filled in by the institution". */
  unused: z.array(z.string()).optional(),
});

/** A schema that accepts any function and types it as `Callback`, since a function's signature cannot be checked at runtime. */
function createFunctionSchema<Callback extends (...args: never[]) => unknown>() {
  return z.custom<Callback>((candidate) => typeof candidate === 'function', { message: 'Expected a function' });
}

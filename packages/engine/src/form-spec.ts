/**
 * @module
 * Definition of each form as a plain JSON. Anything that depends on the answers is an {@link Expression}, based on JSON Logic (https://jsonlogic.com).
 */
import { z } from 'zod';
import { writtenAsSchema } from './schemas';
import type { validators } from './validators';

// ---- Expressions

/**
 * How `formatDate` writes a date. All of them give `null` while the date is missing or half-typed.
 * - `DDMMYYYY`, `DDMMYY`: digits only, for rows of boxes
 * - `DD.MM.YYYY`: on a plain line
 * - `day`, `month`, `year`, `yearShort`: one part, for papers like "..... / ..... 20...."
 * - `monthName`: the month in Romanian words, like "ianuarie"
 */
export const dateFormatSchema = z.enum(['DDMMYYYY', 'DDMMYY', 'DD.MM.YYYY', 'day', 'month', 'year', 'yearShort', 'monthName']);
export type DateFormat = z.infer<typeof dateFormatSchema>;

/**
 * A "computed" value from existing answers. For example, the household income can be computed by adding the income of each family member.
 * The operations are some of JSON Logic's (https://jsonlogic.com/operations.html), plus a few of our own at the end. More are added when a form needs them. Where ours differ:
 * - arithmetic with a part that is not a number gives `null`, so a total with a missing amount is not printed;
 * - `<`, `<=`, `>` and `>=` compare typed digits as numbers, and other text as text, like ISO dates.
 *
 * Each operation's operands are a getter, so the schema can refer to itself and zod can still infer its type.
 * A list is only allowed where an operation takes one, never as a value on its own.
 */
export const expressionSchema = z.union([
  // Values written as is
  z.string(), z.number(), z.boolean(), z.null(),
  // Reading answers, as they end up on the paper: `null` for a hidden question, and the value filled in for a question filled in automatically instead of asked.
  z.strictObject({ var: z.tuple([z.string()]) }),
  // Logic
  z.strictObject({ get '==='() { return createBinaryOperandsSchema(); } }),
  z.strictObject({ get '!=='() { return createBinaryOperandsSchema(); } }),
  z.strictObject({ get '!'() { return createUnaryOperandsSchema(); } }),
  z.strictObject({ get '!!'() { return createUnaryOperandsSchema(); } }),
  z.strictObject({ get and() { return z.array(expressionSchema); } }),
  z.strictObject({ get or() { return z.array(expressionSchema); } }),
  // [condition, then, condition, then, …, otherwise]
  z.strictObject({ get if() { return z.array(expressionSchema); } }),
  // Comparing numbers, or ISO dates as text
  z.strictObject({ get '<'() { return createBinaryOperandsSchema(); } }),
  z.strictObject({ get '<='() { return createBinaryOperandsSchema(); } }),
  z.strictObject({ get '>'() { return createBinaryOperandsSchema(); } }),
  z.strictObject({ get '>='() { return createBinaryOperandsSchema(); } }),
  // Arithmetic
  z.strictObject({ get '+'() { return z.array(expressionSchema); } }),
  z.strictObject({ get '-'() { return createBinaryOperandsSchema(); } }),
  z.strictObject({ get '/'() { return createBinaryOperandsSchema(); } }),
  // Text
  z.strictObject({ get cat() { return z.array(expressionSchema); } }),
  // [text]: how many characters it has, without the spaces around it
  z.strictObject({ get length() { return createUnaryOperandsSchema(); } }),
  // [text, pattern]: whether the text matches a regular expression, letters in either case, like `"^\\s*bucure"` for "București" typed in any way
  z.strictObject({ get match() { return z.tuple([expressionSchema, createPatternSchema()]); } }),
  // [text, pattern, replacement]: every part of the text that matches a regular expression replaced, letters in either case, like `["RO 123", "^\\s*RO|\\s", ""]`
  z.strictObject({ get replace() { return z.tuple([expressionSchema, createPatternSchema(), expressionSchema]); } }),
  // [text, [length, length, …]]: the text split over printed lines that hold this many characters each, never dropping a word
  z.strictObject({ get fillLines() { return z.tuple([expressionSchema, z.array(z.int().positive()).min(1)]); } }),
  // Lists. Where a list is expected, either the list itself or an expression that gives one, like a question with several answers.
  // [needle, haystack]
  z.strictObject({ get in() { return z.tuple([expressionSchema, createListOperandSchema()]); } }),
  // [list, test]
  z.strictObject({ get all() { return z.tuple([createListOperandSchema(), expressionSchema]); } }),
  z.strictObject({ get some() { return z.tuple([createListOperandSchema(), expressionSchema]); } }),
  z.strictObject({ get none() { return z.tuple([createListOperandSchema(), expressionSchema]); } }),
  z.strictObject({ get filter() { return z.tuple([createListOperandSchema(), expressionSchema]); } }),
  // Our own operations, provided by the engine
  z.strictObject({ get filled() { return createUnaryOperandsSchema(); } }),
  // [amount, amount, …]: amounts typed like "2.500,50 lei" added up. Ones left empty count as 0; `null` when one cannot be read.
  z.strictObject({ get sum() { return z.array(expressionSchema); } }),
  // [list]
  z.strictObject({ get count() { return z.tuple([createListOperandSchema()]); } }),
  // [list, index]: one item, counting from 0, or from the end when negative; `null` when there is none
  z.strictObject({ get at() { return z.tuple([createListOperandSchema(), expressionSchema]); } }),
  // [list, separator]: the parts that are filled in, with the separator between them
  z.strictObject({ get join() { return z.tuple([createListOperandSchema(), expressionSchema]); } }),
  z.strictObject({ today: z.tuple([]) }),
  // [isoDate, months]
  z.strictObject({ get addMonths() { return createBinaryOperandsSchema(); } }),
  // [isoDate, days]: the date that many days later, or earlier when negative
  z.strictObject({ get addDays() { return createBinaryOperandsSchema(); } }),
  // [isoDate, format]
  z.strictObject({ get formatDate() { return z.tuple([expressionSchema, dateFormatSchema]); } }),
  z.strictObject({ get parseAmount() { return createUnaryOperandsSchema(); } }),
  // [number]: written as amounts are on Romanian papers, like "2500" or "2500,50", for an amount inside a sentence
  z.strictObject({ get formatAmount() { return createUnaryOperandsSchema(); } }),
  // [number]: written with a decimal comma and up to 6 decimals, like "0,75" for a mass in tonnes. A number printed as it is gets the 2 decimals of an amount instead
  z.strictObject({ get formatNumber() { return createUnaryOperandsSchema(); } }),
  // [amount]: a typed amount of lei in words, like "douăsprezece mii cinci sute de lei", as contracts want it; `null` when it is not an amount, or from a billion up
  z.strictObject({ get amountInWords() { return createUnaryOperandsSchema(); } }),
  // [amount]: a typed amount of lei with the thousands marked, like "12.500,50"; `null` when it is not an amount, or from a billion up
  z.strictObject({ get amountInFigures() { return createUnaryOperandsSchema(); } }),
  z.strictObject({ get round() { return createUnaryOperandsSchema(); } }),
  z.strictObject({ get ceil() { return createUnaryOperandsSchema(); } }),
  // [text, times]
  z.strictObject({ get repeat() { return createBinaryOperandsSchema(); } }),
  // [taxId]: whether a Romanian company's tax ID (CUI/CIF) has the right check digit, typed with or without "RO" and spaces
  z.strictObject({ get isCompanyTaxId() { return createUnaryOperandsSchema(); } }),
  // [cnp]: the date of birth in a valid CNP, as an ISO date, for people born from 1900 to 2099; `null` for any other CNP
  z.strictObject({ get birthDateFromCnp() { return createUnaryOperandsSchema(); } }),
  // [iban]: the bank's name, or "" for a bank we do not know, so a suggestion made from an earlier IBAN is cleared
  z.strictObject({ get bankFromIban() { return createUnaryOperandsSchema(); } }),
]);
export type Expression = z.infer<typeof expressionSchema>;

/**
 * The regular expression of a `match` or `replace` pattern: letters match in either case, and letters like "ș" count as one.
 * `replace` replaces every match, so its pattern is global. Throws when the pattern is not a regular expression.
 */
export function createMatchPattern(
  /** The pattern, as written in the spec. */
  pattern: string,
  /** The operation it is for. */
  operation: 'match' | 'replace',
): RegExp {
  return new RegExp(pattern, operation === 'replace' ? 'giu' : 'iu');
}

// ---- Building blocks

/** The name of an answer or a calculation, as `var` reads it. Letters, digits and `_`, starting with a letter. */
export const answerKeySchema = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/);

/** An answer filled in for the user ahead of time, which they can still change: an expression, or a list of them for a question with several answers, like `["heating"]`. */
export const prefilledAnswerSchema = z.union([expressionSchema, z.array(expressionSchema)]);

/**
 * The name of a spot in layout.json. The property that holds it says which kind of spot it must be:
 * `pdf` names a text spot, where text is written, and `tick` names a check spot, which gets an X.
 */
export const layoutSpotNameSchema = z.string().min(1);

/** Text shown, or not, depending on the answers. */
export const conditionalTextSchema = z.strictObject({
  /** The text. A plain string, or an expression that gives one. */
  text: expressionSchema,
  /** When the text applies. Default: always. */
  when: expressionSchema.optional(),
});

/** One answer to pick. */
export const optionSchema = z.strictObject({
  /** What is saved as the answer. Never shown. */
  value: z.string().min(1),
  /** What the user reads. */
  label: z.string().min(1),
  /** A line under the label, to help choose. */
  hint: z.string().optional(),
  /** The tick box that gets an X on the paper when this option is chosen. */
  tick: layoutSpotNameSchema.optional(),
  /** When the option is offered. Default: always. A chosen option that is no longer offered is dropped from the answer. */
  show: expressionSchema.optional(),
});

/** One answer to pick, in a question where several can be picked. */
export const multiOptionSchema = optionSchema.extend({
  /** Picking this one clears the others, and picking another clears it. For answers like "none of these". */
  exclusive: z.boolean().optional(),
});

/** Options shown together under a heading, in a dropdown. */
export const optionGroupSchema = z.strictObject({
  /** The heading of the group. */
  label: z.string().min(1),
  /** The options in the group. */
  options: z.array(optionSchema).min(1),
});

/** A check, beyond "is it filled in", that a typed answer must pass. Dates are always checked, so they have none. */
export const validatorNameSchema = z.enum(['cnp', 'iban', 'phone', 'email', 'sector', 'amount', 'number'] as const satisfies readonly Exclude<keyof typeof validators, 'date'>[]);

/**
 * Answers a question suggests for other questions, by their key, worked out again each time it is answered.
 * A suggestion replaces the other answer only while that answer is empty or still the previous suggestion.
 * `null` suggests nothing, leaving the other answer as it is; `""` clears an earlier suggestion.
 */
export const fillsSchema = z.record(answerKeySchema, expressionSchema);

/** Instead of asking, the answer is worked out, for as long as `when` holds. */
export const calculateSchema = z.strictObject({
  /** When to work the answer out instead of asking. While it holds, the question is hidden. */
  when: expressionSchema,
  /** The answer. For example `{ "var": ["applicant_cnp"] }` to copy another answer. `null` means not known yet. */
  value: expressionSchema,
});

// ---- Fields

/** What every field has, questions or not. */
const fieldBaseSchema = z.strictObject({
  /** Unique within the form. Answers are saved under it, and `var` reads them with it. */
  key: answerKeySchema,
  /** When the field is shown. Default: always. A hidden question gives `null`, so nothing is printed for it. */
  show: expressionSchema.optional(),
});

/** What every question has. */
const questionBaseSchema = fieldBaseSchema.extend({
  /** The question, as the user reads it. */
  label: z.string().min(1),
  /** A line under the question, with an example or where to find the answer. */
  hint: z.string().optional(),
  /** How wide the question is, in columns out of 6. Default: 6. */
  width: z.literal([1, 2, 3, 4, 6]).optional(),
  /** Whether an answer is needed to go on. `true`, or an expression for "only in some cases". Default: not needed. */
  required: expressionSchema.optional(),
  /** Work the answer out instead of asking, in some cases. */
  calculate: calculateSchema.optional(),
  /** Answers this one suggests for other questions; for example the bank's name from an IBAN, or the size of the family from the number of children. */
  fills: fillsSchema.optional(),
});

/** A question answered by typing. */
export const textFieldSchema = questionBaseSchema.extend({
  type: z.literal('text'),
  /** Where the answer is written on the paper. Default: nowhere, for answers only used in calculations. */
  pdf: layoutSpotNameSchema.optional(),
  /** The check the answer must pass. */
  validate: validatorNameSchema.optional(),
  /** Which keyboard phones show. Default: letters. */
  inputMode: z.enum(['numeric', 'tel']).optional(),
  /** An HTML autocomplete token, like "family-name". Only for the user's own details, never for other people's. */
  autocomplete: z.string().min(1).optional(),
  /** Common answers, offered as the user types. Any other answer is still accepted. */
  suggestions: z.array(z.string().min(1)).optional(),
});

/** A question answered with a date. Saved as an ISO date, like "2026-12-28". */
export const dateFieldSchema = questionBaseSchema.extend({
  type: z.literal('date'),
  /** Where the date is written on the paper. */
  pdf: layoutSpotNameSchema.optional(),
  /** How the date is written on the paper. `boxes`: DDMMYY, one digit per box. `line`: DD.MM.YYYY. Default: `boxes`. */
  format: z.enum(['boxes', 'line']).optional(),
  /** The key of another date this one cannot be before, like the end of a period and its start. */
  notBefore: answerKeySchema.optional(),
});

/** A question answered by picking one option from a dropdown, for long lists. */
export const selectFieldSchema = questionBaseSchema.extend({
  type: z.literal('select'),
  /** Where the chosen option's value is written on the paper, for papers that want it written rather than ticked. */
  pdf: layoutSpotNameSchema.optional(),
  /** The options, either in one list or in groups under headings. */
  options: z.union([z.array(optionSchema).min(1), z.array(optionGroupSchema).min(1)]),
});

/** A question answered by picking one option from buttons, for short lists. */
export const choiceFieldSchema = questionBaseSchema.extend({
  type: z.literal('choice'),
  /** Where the chosen option's value is written on the paper, for papers that want it written rather than ticked. */
  pdf: layoutSpotNameSchema.optional(),
  /** The options. */
  options: z.array(optionSchema).min(2),
});

/** A question answered by picking any number of options. The answer is the list of their values. */
export const multiFieldSchema = questionBaseSchema.extend({
  type: z.literal('multi'),
  /** The options. Each one ticks its own box on the paper. */
  options: z.array(multiOptionSchema).min(1),
});

/** A single box the user ticks, answered yes or no. Saved as `true` or `false`. */
export const checkFieldSchema = questionBaseSchema.extend({
  type: z.literal('check'),
  /** The tick box that gets an X on the paper when the box is ticked. Default: none, for ticks only used in conditions. */
  tick: layoutSpotNameSchema.optional(),
});

/** A heading inside a section, to split a long list of questions. Not a question. */
export const headingFieldSchema = fieldBaseSchema.extend({
  type: z.literal('heading'),
  /** The heading. */
  label: z.string().min(1),
});

/** A paragraph shown between questions. Not a question. */
export const noteFieldSchema = fieldBaseSchema.extend({
  type: z.literal('note'),
  /** The paragraph. A plain string, or an expression for text that depends on the answers. */
  text: expressionSchema,
});

/** A button that fills in several answers at once, like "same address as mine". Not a question. */
export const quickFieldSchema = fieldBaseSchema.extend({
  type: z.literal('quick'),
  /** The text of the button. */
  label: z.string().min(1),
  /** The answers one tap fills in, by their key. The user can still change them afterwards. */
  set: z.record(answerKeySchema, expressionSchema),
});

/** Anything a section shows: a question, a heading, a note or a button. */
export const fieldSchema = z.discriminatedUnion('type', [
  textFieldSchema, dateFieldSchema, selectFieldSchema, choiceFieldSchema, multiFieldSchema, checkFieldSchema,
  headingFieldSchema, noteFieldSchema, quickFieldSchema,
]);

// ---- Structure

/** Fields shown together, under an optional title. */
export const sectionSchema = z.strictObject({
  /** The title above the fields. */
  title: z.string().optional(),
  /** When the section is shown. Default: always. Hiding a section hides all its fields. */
  show: expressionSchema.optional(),
  /** The fields, in order. */
  fields: z.array(fieldSchema).min(1),
});

/** One screen of the form. */
export const stepSchema = z.strictObject({
  /** The entry in the sidebar. Steps next to each other with the same group share one entry. */
  group: z.string().min(1),
  /** The heading of the screen. */
  title: z.string().min(1),
  /** A paragraph under the heading. */
  intro: z.string().optional(),
  /** When the step is shown. Default: always. Hiding a step hides all its fields. */
  show: expressionSchema.optional(),
  /** The last step, where the user downloads the PDF. Exactly one step of a form is the last. */
  final: z.boolean().optional(),
  /** The sections, in order. Only the last step can have none, when there is nothing left to ask before the download. */
  sections: z.array(sectionSchema),
});

/** Text written on the paper that is not simply an answer, like a name joined into one line. */
export const printedTextSchema = z.strictObject({
  /** Where it is written. */
  pdf: layoutSpotNameSchema,
  /** What is written. `null` writes nothing. */
  value: expressionSchema,
  /** How it is written. Default: in capitals. */
  writtenAs: writtenAsSchema.optional(),
});

/** A box ticked on the paper that no option ticks, like one the paper wants ticked whenever a line next to it is filled in. */
export const printedTickSchema = z.strictObject({
  /** The box that gets an X. */
  tick: layoutSpotNameSchema,
  /** When it gets one. */
  when: expressionSchema,
});

/** Something put on the paper that is not simply an answer: text, or a tick. */
export const printedValueSchema = z.union([printedTextSchema, printedTickSchema]);

/** A page kept in the download. */
export const keptPageSchema = z.strictObject({
  /** The page, counting from 0. */
  page: z.int().nonnegative(),
  /** When the page is kept. Default: always. */
  when: expressionSchema.optional(),
});

/** A form: its questions, and what to write on the paper from the answers. */
export const formSpecSchema = z.strictObject({
  /** The version of this spec the form is written in, so the format can change later without breaking old forms. */
  specVersion: z.literal(1),
  /** What to have at hand before starting, shown on the first screen. */
  prepare: z.array(z.string().min(1)),
  /** The name of the downloaded PDF, without ".pdf". */
  fileName: expressionSchema,
  /** The answers a new form starts with, by their key. For example `{ "signedOn": { "today": [] } }`. */
  defaults: z.record(answerKeySchema, prefilledAnswerSchema),
  /**
   * Named values worked out from the answers, by their name. Read with `var`, like answers, so their names
   * cannot be the key of a field. They can use each other, as long as none ends up depending on itself.
   */
  calculations: z.record(answerKeySchema, expressionSchema),
  /** The screens, in order. */
  steps: z.array(stepSchema).min(1),
  /** What to put on the paper besides the answers themselves: totals, dates split into boxes, names joined into one line, boxes ticked on their own. */
  printed: z.array(printedValueSchema),
  /** The pages kept in the download. Default: all of them. */
  pages: z.array(keptPageSchema).min(1).optional(),
  /** Papers to bring along with the form. */
  attachments: z.array(conditionalTextSchema),
  /** What to do with the printed form, shown after the download. */
  after: z.array(conditionalTextSchema),
  /** Spots in layout.json that are left blank on purpose, like "filled in by the institution". */
  unused: z.array(z.string().min(1)).optional(),
});

export type LayoutSpotName = z.infer<typeof layoutSpotNameSchema>;
export type ConditionalText = z.infer<typeof conditionalTextSchema>;
export type Option = z.infer<typeof optionSchema>;
export type MultiOption = z.infer<typeof multiOptionSchema>;
export type OptionGroup = z.infer<typeof optionGroupSchema>;
export type ValidatorName = z.infer<typeof validatorNameSchema>;
export type Calculate = z.infer<typeof calculateSchema>;
export type TextField = z.infer<typeof textFieldSchema>;
export type DateField = z.infer<typeof dateFieldSchema>;
export type SelectField = z.infer<typeof selectFieldSchema>;
export type ChoiceField = z.infer<typeof choiceFieldSchema>;
export type MultiField = z.infer<typeof multiFieldSchema>;
export type CheckField = z.infer<typeof checkFieldSchema>;
export type HeadingField = z.infer<typeof headingFieldSchema>;
export type NoteField = z.infer<typeof noteFieldSchema>;
export type QuickField = z.infer<typeof quickFieldSchema>;
export type Field = z.infer<typeof fieldSchema>;
export type Section = z.infer<typeof sectionSchema>;
export type Step = z.infer<typeof stepSchema>;
export type PrintedText = z.infer<typeof printedTextSchema>;
export type PrintedTick = z.infer<typeof printedTickSchema>;
export type PrintedValue = z.infer<typeof printedValueSchema>;
export type KeptPage = z.infer<typeof keptPageSchema>;
export type FormSpec = z.infer<typeof formSpecSchema>;

/** The operand of a unary operator, like `!`. */
function createUnaryOperandsSchema() {
  return z.tuple([expressionSchema]);
}

/** The two operands of a binary operator, like `===` or `<`. */
function createBinaryOperandsSchema() {
  return z.tuple([expressionSchema, expressionSchema]);
}

/** A regular expression written as text, refused when loading the form if it is not one. */
function createPatternSchema() {
  return z.string().min(1).refine(isRegularExpression, { message: 'Not a regular expression' });
}

/** Whether a text is a regular expression `match` can use. */
function isRegularExpression(
  /** The pattern. */
  pattern: string,
): boolean {
  try {
    createMatchPattern(pattern, 'match');
    return true;
  } catch {
    return false;
  }
}

/** Where an operation takes a list: the list itself, or an expression that gives one, like `{ "var": ["benefits"] }`. */
function createListOperandSchema() {
  return z.union([z.array(expressionSchema), expressionSchema]);
}

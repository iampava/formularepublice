// What the "suggest a form" box sends. The browser and the API check it with the same schema, so their rules cannot drift apart.
import { z } from 'zod';
import { humanCheckQuestionIds, isHumanCheckAnswerCorrect } from './human-check.ts';

const wrongHumanCheckAnswerMessage = 'Răspunsul nu este corect. Mai încercați o dată.';

/** The fields, before the human check is verified. All messages are Romanian, shown under the field they are about. */
const suggestionFieldsSchema = z.strictObject({
  formName: z.string().trim().min(1, 'Spuneți-ne numele formularului.').max(200, 'Scrieți un nume mai scurt.'),
  institution: z.string().trim().max(200, 'Scrieți un nume mai scurt.').transform(turnEmptyIntoNull),
  /** Where the institution publishes the blank PDF; we download it from there. */
  pdfUrl: z
    .string()
    .trim()
    .min(1, 'Avem nevoie de linkul către PDF, de pe site-ul instituției.')
    .max(2000, 'Linkul este prea lung.')
    .pipe(z.url({ protocol: /^https?$/, hostname: z.regexes.domain, error: 'Copiați adresa întreagă, cu https:// la început.' })),
  email: z
    .string()
    .trim()
    .max(320, 'Adresa de e-mail este prea lungă.')
    .pipe(z.union([z.literal(''), z.email('Adresa de e-mail nu este validă.')]))
    .transform(turnEmptyIntoNull),
  /** A question we never asked can only come from an old page or a bot. */
  humanCheckQuestionId: z.enum(humanCheckQuestionIds, 'Reîncărcați pagina și încercați din nou.'),
  humanCheckAnswer: z.string().trim().min(1, 'Răspundeți la întrebare, ca să știm că nu sunteți un robot.').max(100, 'Răspunsul este prea lung.'),
});

export type SuggestionFieldName = keyof z.input<typeof suggestionFieldsSchema>;

const suggestionFieldNameSchema = suggestionFieldsSchema.keyof();

/** Every field of a suggestion, for going over a rejection field by field. */
export const suggestionFieldNames: readonly SuggestionFieldName[] = suggestionFieldNameSchema.options;

/** A whole suggestion, used by the form's resolver and by the API. It is only valid when the human check is answered right. */
export const suggestionSchema = suggestionFieldsSchema.superRefine((suggestion, context) => {
  if (!isHumanCheckAnswerCorrect(suggestion.humanCheckQuestionId, suggestion.humanCheckAnswer)) {
    context.addIssue({ code: 'custom', path: ['humanCheckAnswer'], message: wrongHumanCheckAnswerMessage });
  }
});

/** What the browser fills in, before trimming. */
export type SuggestionInput = z.input<typeof suggestionSchema>;
/** What the API stores: trimmed, with empty optional fields as null. */
export type Suggestion = z.output<typeof suggestionSchema>;

/** What the API answers when a suggestion is refused, keyed by the field to show the message under. */
export const suggestionRejectionSchema = z.strictObject({
  fieldErrors: z.partialRecord(suggestionFieldNameSchema, z.string()),
});

export type SuggestionRejection = z.infer<typeof suggestionRejectionSchema>;
export type SuggestionFieldErrors = SuggestionRejection['fieldErrors'];

/** Turns what zod found wrong into one message per field, the first one for each. */
export function getSuggestionFieldErrors(
  /** The error from parsing with `suggestionSchema`. */
  suggestionError: z.ZodError<Suggestion>,
): SuggestionFieldErrors {
  const fieldErrors: SuggestionFieldErrors = {};
  for (const issue of suggestionError.issues) {
    const fieldName = issue.path.at(0);
    if (isSuggestionFieldName(fieldName) && fieldErrors[fieldName] == null) fieldErrors[fieldName] = issue.message;
  }
  return fieldErrors;
}

/** Tells whether a zod issue is about one of the fields, rather than the whole suggestion. */
function isSuggestionFieldName(
  /** The first part of a zod issue path. */
  pathPart: PropertyKey | undefined,
): pathPart is SuggestionFieldName {
  return suggestionFieldNameSchema.safeParse(pathPart).success;
}

/** Stores an optional field left empty as null, so "not given" has one spelling in the database. */
function turnEmptyIntoNull(
  /** A trimmed field. */
  trimmedValue: string,
): string | null {
  return trimmedValue === '' ? null : trimmedValue;
}

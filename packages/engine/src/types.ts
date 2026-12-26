import type { z } from 'zod';
import type { answerTypeSchema, displayTypeSchema, fieldSchema, formSchema, optionSchema, sectionSchema, stepSchema, targetSchema } from './form-schema';
import type { checkSpotSchema, layoutSchema, metaSchema, textSpotSchema } from './schemas';

/** An answer, or `null` when there is none (not given, hidden, or not known yet). */
export type Value = string | string[] | boolean | null;
/** The user's answers, by question key. Kept loose: each form has its own keys. */
export type Data = Record<string, any>;
export type When = (data: Data) => boolean;

export type TextSpot = z.infer<typeof textSpotSchema>;
export type CheckSpot = z.infer<typeof checkSpotSchema>;
export type Layout = z.infer<typeof layoutSchema>;
export type Meta = z.infer<typeof metaSchema>;

// The parts of a form, derived from the schema that checks form.ts when it is loaded, so the two cannot drift apart.
export type Target = z.infer<typeof targetSchema>;
export type Option = z.infer<typeof optionSchema>;
export type AnswerType = z.infer<typeof answerTypeSchema>;
export type DisplayType = z.infer<typeof displayTypeSchema>;
export type Field = z.infer<typeof fieldSchema>;
export type Section = z.infer<typeof sectionSchema>;
export type Step = z.infer<typeof stepSchema>;
export type Form = z.infer<typeof formSchema>;

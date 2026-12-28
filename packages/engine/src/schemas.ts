// The shape of the JSON files next to each form. The types are derived from these, so the two cannot drift apart.
import { z } from 'zod';
import type { validators } from './validators';

/**
 * How text worked out from the answers is written on the paper, when not in capitals as the paper's own lines are: like an answer with this check.
 * - `phone`, `iban`: without the spaces, dots, dashes or brackets people type in them
 * - `email`: exactly as typed
 */
export const writtenAsSchema = z.enum(['phone', 'iban', 'email'] as const satisfies readonly (keyof typeof validators)[]);

/** A measured place on the PDF (points, origin bottom-left). Measured by packages/importer. */
export const textSpotSchema = z.strictObject({
  page: z.int().nonnegative(),
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  cells: z.int().positive().optional(),
  /** Largest text size, for low rows. */
  size: z.number().positive().optional(),
  /** For a row of boxes: `right` puts text shorter than the row in its last boxes, as papers ask for some tax IDs. Default: from the first box. */
  align: z.literal('right').optional(),
}).refine((textSpot) => textSpot.align == null || textSpot.cells != null, { message: 'Only a row of boxes (cells) can be aligned' });

export const checkSpotSchema = z.strictObject({
  page: z.int().nonnegative(),
  /** Centre x, centre y, half-size of the X. */
  check: z.tuple([z.number(), z.number(), z.number().positive()]),
});

/** layout.json: where each answer goes on the PDF, by name. */
export const layoutSchema = z.record(z.string(), z.union([textSpotSchema, checkSpotSchema]));

/** meta.json: what the list of forms shows, without loading the form itself. All text is Romanian. */
export const metaSchema = z.strictObject({
  /** Page address. */
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  description: z.string().min(1),
  /** The kind of office that takes the form. Reuse an existing value where one fits: people filter by it. */
  institution: z.string().min(1),
  /** Cities whose offices use this very form. Empty: valid in the whole country. */
  cities: z.array(z.string().min(1)),
  /** Other words people may search for. */
  keywords: z.string().min(1),
  /** Which official version this is. */
  source: z.string().min(1),
  /** Title for search engines, about 60 characters, with the words people search for. */
  seoTitle: z.string().min(1).max(65),
  /** What the form is for, one or two paragraphs. Only what the form or the institution says. */
  about: z.array(z.string().min(1)).min(1),
  faq: z.array(z.strictObject({ question: z.string().min(1), answer: z.string().min(1) })).min(1),
});

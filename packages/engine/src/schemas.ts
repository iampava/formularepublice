// The shape of the JSON files next to each form. The types are derived from these, so the two cannot drift apart.
// zod/mini instead of zod: these also run in the browser, where it is about 18 KB smaller (gzipped).
import * as z from 'zod/mini';

/** A measured place on the PDF (points, origin bottom-left). Measured by packages/importer. */
export const textSpotSchema = z.strictObject({
  page: z.int().check(z.nonnegative()),
  x: z.number(),
  y: z.number(),
  w: z.number().check(z.positive()),
  cells: z.optional(z.int().check(z.positive())),
  /** Largest text size, for low rows. */
  size: z.optional(z.number().check(z.positive())),
});

export const checkSpotSchema = z.strictObject({
  page: z.int().check(z.nonnegative()),
  /** Centre x, centre y, half-size of the X. */
  check: z.tuple([z.number(), z.number(), z.number().check(z.positive())]),
});

/** layout.json: where each answer goes on the PDF, by name. */
export const layoutSchema = z.record(z.string(), z.union([textSpotSchema, checkSpotSchema]));

/** meta.json: what the list of forms shows, without loading the form itself. All text is Romanian. */
export const metaSchema = z.strictObject({
  /** Page address. */
  slug: z.string().check(z.regex(/^[a-z0-9-]+$/)),
  title: z.string().check(z.minLength(1)),
  description: z.string().check(z.minLength(1)),
  /** The kind of office that takes the form. Reuse an existing value where one fits: people filter by it. */
  institution: z.string().check(z.minLength(1)),
  /** Cities whose offices use this very form. Empty: valid in the whole country. */
  cities: z.array(z.string().check(z.minLength(1))),
  /** Other words people may search for. */
  keywords: z.string().check(z.minLength(1)),
  /** Which official version this is. */
  source: z.string().check(z.minLength(1)),
  /** Title for search engines, about 60 characters, with the words people search for. */
  seoTitle: z.string().check(z.minLength(1), z.maxLength(65)),
  /** What the form is for, one or two paragraphs. Only what the form or the institution says. */
  about: z.array(z.string().check(z.minLength(1))).check(z.minLength(1)),
  faq: z.array(z.strictObject({ question: z.string().check(z.minLength(1)), answer: z.string().check(z.minLength(1)) })).check(z.minLength(1)),
});

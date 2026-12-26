import { z } from 'zod';

/**
 * What is kept in the tab. It may have been written by an older version of the site, so it is checked when read.
 *
 * Answers are the engine's `Value`, which includes `null` (no answer). A saved `null` is accepted here and dropped by `keepFittingAnswers`.
 */
const progressSchema = z.object({
  data: z.record(z.string(), z.union([z.string(), z.array(z.string()), z.boolean(), z.null()])),
  step: z.int().nonnegative(),
  visited: z.array(z.int().nonnegative()),
});

/** Progress lives only in this tab: gone when it closes, never sent anywhere. */
export type Progress = z.infer<typeof progressSchema>;

/** The progress saved in this tab, or null if there is none that can be used. */
export function loadProgress(
  /** The form's folder name in packages/forms. */
  formId: string,
): Progress | null {
  try {
    const savedText = sessionStorage.getItem(getStorageKey(formId));
    if (savedText == null) return null;

    const savedProgress = progressSchema.safeParse(JSON.parse(savedText));
    if (!savedProgress.success) return null;

    return savedProgress.data;
  } catch {
    return null; // storage blocked or unreadable: start fresh
  }
}

export function clearProgress(formId: string) {
  try {
    sessionStorage.removeItem(getStorageKey(formId));
  } catch { /* nothing was saved either */ }
}

export function saveProgress(formId: string, progress: Progress) {
  try {
    sessionStorage.setItem(getStorageKey(formId), JSON.stringify(progress));
  } catch { /* the form still works, it just won't survive a refresh */ }
}

/** The name a form's progress is saved under. */
function getStorageKey(
  /** The form's folder name in packages/forms. */
  formId: string,
): string {
  return `form:${formId}`;
}

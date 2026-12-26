import { z } from 'zod';

/** What is kept in the tab. It may have been written by an older version of the site, so it is checked when read. */
const progressSchema = z.object({
  data: z.record(z.string(), z.union([z.string(), z.array(z.string()), z.boolean()])),
  step: z.int().nonnegative(),
  visited: z.array(z.int().nonnegative()),
});

/** Progress lives only in this tab: gone when it closes, never sent anywhere. */
export type Progress = z.infer<typeof progressSchema>;

/**
 * The progress saved in this tab, or null if there is none that can be used.
 */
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

/**
 * Forgets the progress saved in this tab.
 */
export function clearProgress(
  /** The form's folder name in packages/forms. */
  formId: string,
): void {
  try {
    sessionStorage.removeItem(getStorageKey(formId));
  } catch { /* nothing was saved either */ }
}

/**
 * Keeps the progress in this tab, so a refresh continues where the user was.
 */
export function saveProgress(
  /** The form's folder name in packages/forms. */
  formId: string,
  /** The answers, the current step and the steps seen. */
  progress: Progress,
): void {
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

import * as z from 'zod/mini';

/** What is kept in the tab. It may have been written by an older version of the site, so it is checked when read. */
const progressSchema = z.object({
  data: z.record(z.string(), z.union([z.string(), z.array(z.string()), z.boolean()])),
  step: z.int().check(z.nonnegative()),
  visited: z.array(z.int().check(z.nonnegative())),
});

/** Progress lives only in this tab: gone when it closes, never sent anywhere. */
export type Progress = z.infer<typeof progressSchema>;

const key = (formId: string) => `form:${formId}`;

/** The progress saved in this tab, or null if there is none that can be used. */
export function loadProgress(
  /** The form's folder name in packages/forms. */
  formId: string,
): Progress | null {
  try {
    return progressSchema.safeParse(JSON.parse(sessionStorage.getItem(key(formId)) ?? 'null')).data ?? null;
  } catch {
    return null; // storage blocked or unreadable: start fresh
  }
}

export function clearProgress(formId: string) {
  try {
    sessionStorage.removeItem(key(formId));
  } catch { /* nothing was saved either */ }
}

export function saveProgress(formId: string, progress: Progress) {
  try {
    sessionStorage.setItem(key(formId), JSON.stringify(progress));
  } catch { /* the form still works, it just won't survive a refresh */ }
}

/*
 * Where a form's progress is saved in the tab, kept apart from storage.ts so the form's page can check for progress
 * without loading zod, which storage.ts needs to read the progress back.
 */

/** The name a form's progress is saved under. */
export function getProgressStorageKey(
  /** The form's folder name in packages/forms. */
  formId: string,
): string {
  return `form:${formId}`;
}

/** Whether this tab has anything saved for the form, without checking that it can be used. */
export function hasSavedProgress(
  /** The form's folder name in packages/forms. */
  formId: string,
): boolean {
  try {
    return sessionStorage.getItem(getProgressStorageKey(formId)) != null;
  } catch {
    return false; // storage blocked: nothing could have been saved
  }
}

import type { Data } from '@formulare/engine/types';

/** Progress lives only in this tab: gone when it closes, never sent anywhere. */
export interface Progress { data: Data; step: number; visited: number[] }

const key = (formId: string) => `form:${formId}`;

export function loadProgress(formId: string): Progress | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key(formId)) ?? 'null');
    return saved?.data ? saved : undefined;
  } catch {
    return undefined; // storage blocked or unreadable: start fresh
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

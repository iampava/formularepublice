// Typed readers for the user's answers. Forms narrow an answer through these instead of trusting its type.
import type { Data } from './types';

/**
 * Reads the answer to a text-like question (text, date, select, choice). Gives `null` when there is no such answer,
 * or when the answer is not text, for example saved before the question changed type.
 */
export function getText(
  /** The user's answers. */
  answers: Data,
  /** The question key. */
  key: string,
): string | null {
  const storedAnswer = answers[key];
  return typeof storedAnswer === 'string' ? storedAnswer : null;
}

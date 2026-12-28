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

/** Reads a text answer after a short label, as in "nr. 12". Gives `null` when the question is not answered. */
export function getLabelledAnswer(
  /** The user's answers. */
  answers: Data,
  /** The question key. */
  key: string,
  /** What to print before the answer, like "nr.". */
  label: string,
): string | null {
  const textAnswer = getText(answers, key);
  return textAnswer ? `${label} ${textAnswer}` : null;
}

/** Reads the answer to a 'multi' question: the chosen option values. Gives an empty list, not `null`, when nothing is chosen, since that is what "nothing chosen" means. */
export function getList(
  /** The user's answers. */
  answers: Data,
  /** The question key. */
  key: string,
): string[] {
  const storedAnswer = answers[key];
  return Array.isArray(storedAnswer) ? storedAnswer : [];
}

/** Reads the answer to a 'check' question: whether it is ticked. Gives `false`, not `null`, when it is not answered, since an unanswered tick box is not ticked. */
export function getFlag(
  /** The user's answers. */
  answers: Data,
  /** The question key. */
  key: string,
): boolean {
  return answers[key] === true;
}

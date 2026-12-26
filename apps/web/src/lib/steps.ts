import type { Step } from '@formulare/engine/types';

/** The screen of a form at an index. Indexes come from the form's own steps, so a missing screen is a bug and throws. */
export function getStepAt(
  /** All the screens of the form. */
  steps: Step[],
  /** Which screen, from 0. */
  stepIndex: number,
): Step {
  const step = stepIndex >= 0 ? steps.at(stepIndex) : undefined;
  if (step == null) throw new Error(`Formularul are ${steps.length} pași, deci nu are pasul ${stepIndex}`);
  return step;
}

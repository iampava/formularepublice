import type { Data, Step } from '@formulare/engine/types';

/** A screen that applies to the user, with its index among all the screens of the form. */
export interface PathScreen { stepIndex: number; step: Step }

/** Finds the screens that apply to the user, given the answers so far, in the order of the form. */
export function getPathScreens(
  /** All the screens of the form. */
  steps: Step[],
  /** The answers given so far, which decide whether a screen with `show` applies. */
  answers: Data,
): PathScreen[] {
  return steps.flatMap((step, stepIndex) => (!step.show || step.show(answers) ? [{ stepIndex, step }] : []));
}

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

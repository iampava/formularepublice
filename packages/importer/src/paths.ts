import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/**
 * The folder of a finished form in packages/forms.
 */
export const getFormDir = (
  /** The form's id, like "child-raising-allowance". */
  formId: string,
) => join(ROOT, 'packages/forms/forms', formId);

/**
 * The folder where the importer writes its measurements of a form.
 */
export const getWorkDir = (
  /** The form's id, or a name made from the PDF's file name. */
  formId: string,
) => join(ROOT, '.import', formId);

/**
 * Whether a text can be a form id: lowercase words joined by "-".
 */
export const isId = (
  /** The text to check. */
  candidateId: string,
) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(candidateId);

/**
 * Paths are typed relative to where the user is, but pnpm runs scripts from the package folder.
 */
export const resolveUserPath = (
  /** A path as the user typed it. */
  userPath: string,
) => resolve(process.env.INIT_CWD ?? process.cwd(), userPath);

/**
 * Prints the message and stops the command with an error code.
 */
export function fail(
  /** What went wrong and what to do instead. */
  message: string,
): never {
  console.error(message);
  process.exit(1);
}

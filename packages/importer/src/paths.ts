import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const getFormDir = (id: string) => join(ROOT, 'packages/forms/forms', id);
export const getWorkDir = (id: string) => join(ROOT, '.import', id);
export const isId = (id: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id);

/** Paths are typed relative to where the user is, but pnpm runs scripts from the package folder. */
export const resolveUserPath = (path: string) => resolve(process.env.INIT_CWD ?? process.cwd(), path);

export function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

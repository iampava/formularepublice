// Every folder in forms/ is a form. Nothing to register by hand.
import { layoutSchema, metaSchema } from '@formulare/engine/schemas';
import type { Form, Meta } from '@formulare/engine/types';

const metaByPath = import.meta.glob<unknown>('./forms/*/meta.json', { eager: true, import: 'default' });
const formLoaderByPath = import.meta.glob<Form>('./forms/*/form.ts', { import: 'default' });
const layoutLoaderByPath = import.meta.glob<unknown>('./forms/*/layout.json', { import: 'default' });
const templateUrlLoaderByPath = import.meta.glob<string>('./forms/*/template.pdf', { query: '?url', import: 'default' });

const previewUrlByPath = import.meta.glob<string>('./forms/*/preview.webp', { eager: true, query: '?url', import: 'default' });

/** What a page needs to know to list or link to a form; does not load the form itself. */
export interface Entry extends Meta { id: string; /** Picture of the first page. */ preview?: string }

export const catalog: Entry[] = Object.entries(metaByPath)
  .map(([metaPath, meta]) => ({ id: metaPath.split('/')[2], preview: previewUrlByPath[metaPath.replace('meta.json', 'preview.webp')], ...metaSchema.parse(meta) }))
  .sort((firstEntry, secondEntry) => firstEntry.title.localeCompare(secondEntry.title, 'ro'));

/**
 * Loads a form with its layout and the URL of its blank PDF.
 */
export async function loadForm(
  /** The name of the form's folder in forms/. */
  formId: string,
) {
  const getFilePath = (fileName: string) => `./forms/${formId}/${fileName}`;
  const [form, layout, templateUrl] = await Promise.all([
    formLoaderByPath[getFilePath('form.ts')](), layoutLoaderByPath[getFilePath('layout.json')](), templateUrlLoaderByPath[getFilePath('template.pdf')](),
  ]);
  return { form, layout: layoutSchema.parse(layout), templateUrl };
}

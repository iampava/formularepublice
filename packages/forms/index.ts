// Every folder in forms/ is a form. Nothing to register by hand.
import { layoutSchema, metaSchema } from '@formulare/engine/schemas';
import type { Form, Meta } from '@formulare/engine/types';

const metas = import.meta.glob<unknown>('./forms/*/meta.json', { eager: true, import: 'default' });
const forms = import.meta.glob<Form>('./forms/*/form.ts', { import: 'default' });
const layouts = import.meta.glob<unknown>('./forms/*/layout.json', { import: 'default' });
const templates = import.meta.glob<string>('./forms/*/template.pdf', { query: '?url', import: 'default' });

const previews = import.meta.glob<string>('./forms/*/preview.webp', { eager: true, query: '?url', import: 'default' });

/** What a page needs to know to list or link to a form; does not load the form itself. */
export interface Entry extends Meta { id: string; /** Picture of the first page. */ preview?: string }

export const catalog: Entry[] = Object.entries(metas)
  .map(([path, meta]) => ({ id: path.split('/')[2], preview: previews[path.replace('meta.json', 'preview.webp')], ...metaSchema.parse(meta) }))
  .sort((a, b) => a.title.localeCompare(b.title, 'ro'));

export async function loadForm(id: string) {
  const getFilePath = (file: string) => `./forms/${id}/${file}`;
  const [form, layout, templateUrl] = await Promise.all([forms[getFilePath('form.ts')](), layouts[getFilePath('layout.json')](), templates[getFilePath('template.pdf')]()]);
  return { form, layout: layoutSchema.parse(layout), templateUrl };
}

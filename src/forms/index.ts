// Every folder in src/forms/ with these four files is a form. Nothing to register by hand.
import type { Form, Layout, Meta } from '../core/types';

const metas = import.meta.glob<Meta>('./*/meta.json', { eager: true, import: 'default' });
const forms = import.meta.glob<Form>('./*/form.ts', { import: 'default' });
const layouts = import.meta.glob<Layout>('./*/layout.json', { import: 'default' });
const templates = import.meta.glob<string>('./*/template.pdf', { query: '?url', import: 'default' });

export const catalog = Object.entries(metas).map(([path, meta]) => ({ id: path.split('/')[1], ...meta }))
  .sort((a, b) => a.title.localeCompare(b.title, 'ro'));
export type Entry = (typeof catalog)[number];

export async function loadForm(id: string) {
  const at = (file: string) => `./${id}/${file}`;
  const [form, layout, templateUrl] = await Promise.all([forms[at('form.ts')](), layouts[at('layout.json')](), templates[at('template.pdf')]()]);
  return { form, layout, templateUrl };
}

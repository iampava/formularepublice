// pnpm preview-form <id>
// Fills in every place of a form's layout.json, to check the positions by eye: .import/<id>/filled.pdf and filled-<n>.png
// Also makes the form's preview.webp (the picture in the list of forms) if it has none.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { z } from 'zod';
import type { fillPdf as fillPdfFunction } from '@formulare/engine/pdf';
import { layoutSchema } from '@formulare/engine/schemas';
import type { Field, Form } from '@formulare/engine/types';
import { renderPages } from './analyze.ts';
import { ROOT, fail, getFormDir, getWorkDir } from './paths.ts';
import { openPdf, renderPage } from './pdf.ts';

const id = process.argv.at(2);
if (!id || !existsSync(join(getFormDir(id), 'layout.json'))) fail('Usage: pnpm preview-form <id>, where packages/forms/forms/<id>/layout.json exists');
const read = (name: string) => readFileSync(join(getFormDir(id), name));

const layout = layoutSchema.parse(JSON.parse(read('layout.json').toString()));
const fields = Object.entries(layout).map(([key, spot]): Field => ('check' in spot
  ? { key, label: key, type: 'choice', options: [{ value: 'x', label: 'x', pdf: key }] }
  : { key, label: key, pdf: key }));
const data = Object.fromEntries(Object.entries(layout).map(([key, spot]) => [key, 'check' in spot ? 'x' : 'Șț'.repeat(20).slice(0, spot.cells ?? 6)]));
const form: Form = { prepare: [], fileName: () => '', defaults: () => ({}), attachments: () => [], after: () => [], steps: [{ group: '', title: '', sections: [{ fields }] }] };

// The engine's imports have no file extensions, so it needs Vite to load.
const vite = await createServer({ root: join(ROOT, 'packages/importer'), configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, ws: false } });
// Vite cannot type what it loads. This checks that the module has a fillPdf function; its signature is trusted to be the engine's.
const enginePdfModuleSchema = z.object({
  fillPdf: z.custom<typeof fillPdfFunction>((value) => typeof value === 'function', 'The engine has no fillPdf function'),
});
const { fillPdf } = enginePdfModuleSchema.parse(await vite.ssrLoadModule('@formulare/engine/pdf'));
const pdf = await fillPdf({ form, title: 'preview', data, layout, template: read('template.pdf'), fontBytes: readFileSync(join(ROOT, 'packages/engine/assets/FormulareSans-Bold.ttf')) });
await vite.close();

const dir = getWorkDir(id);
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'filled.pdf'), pdf);
for (const file of await renderPages(join(dir, 'filled.pdf'), dir, { prefix: 'filled' })) console.log(file);

const picture = join(getFormDir(id), 'preview.webp');
if (!existsSync(picture)) {
  const page = await (await openPdf(join(getFormDir(id), 'template.pdf'))).getPage(1);
  const canvas = await renderPage(page, 640 / page.getViewport({ scale: 1 }).width);
  writeFileSync(picture, canvas.toBuffer('image/webp', 75));
  console.log(picture);
}

// pnpm preview-form <id>
// Fills in every place of a form's layout.json, to check the positions by eye: .import/<id>/filled.pdf and filled-<n>.png
// Also makes the form's preview.webp (the picture in the list of forms) if it has none.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import type { Layout } from '@formulare/engine/types';
import { renderPages } from './analyze.ts';
import { ROOT, fail, formDir, workDir } from './paths.ts';
import { sampleFill } from './sample.ts';
import { openPdf, renderPage } from './pdf.ts';

const id = process.argv[2];
if (!id || !existsSync(join(formDir(id), 'layout.json'))) fail('Usage: pnpm preview-form <id>, where packages/forms/forms/<id>/layout.json exists');
const read = (name: string) => readFileSync(join(formDir(id), name));

const layout: Layout = JSON.parse(read('layout.json').toString());
const { form, data } = sampleFill(layout);

// The engine's imports have no file extensions, so it needs Vite to load.
const vite = await createServer({ root: join(ROOT, 'packages/importer'), configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, ws: false } });
const { fillPdf } = await vite.ssrLoadModule('@formulare/engine/pdf') as typeof import('@formulare/engine/pdf');
const pdf = await fillPdf({ form, title: 'preview', data, layout, template: read('template.pdf'), fontBytes: readFileSync(join(ROOT, 'packages/engine/assets/FormulareSans-Bold.ttf')) });
await vite.close();

const dir = workDir(id);
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'filled.pdf'), pdf);
for (const file of await renderPages(join(dir, 'filled.pdf'), dir, { prefix: 'filled' })) console.log(file);

const picture = join(formDir(id), 'preview.webp');
if (!existsSync(picture)) {
  const page = await (await openPdf(join(formDir(id), 'template.pdf'))).getPage(1);
  const canvas = await renderPage(page, 640 / page.getViewport({ scale: 1 }).width);
  writeFileSync(picture, canvas.toBuffer('image/webp', 75));
  console.log(picture);
}

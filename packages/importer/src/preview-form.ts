// pnpm preview-form <id>
// Fills in every place of a form's layout.json, to check the positions by eye: .import/<id>/filled.pdf and filled-<n>.png
// Also makes the form's preview.webp (the picture in the list of forms) if it has none.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { layoutSchema } from '@formulare/engine/schemas';
import type { Field, Form } from '@formulare/engine/types';
import { renderPages } from './analyze.ts';
import { ROOT, fail, getFormDir, getWorkDir } from './paths.ts';
import { openPdf, renderPage } from './pdf.ts';

const formId = process.argv[2];
if (!formId || !existsSync(join(getFormDir(formId), 'layout.json'))) fail('Usage: pnpm preview-form <id>, where packages/forms/forms/<id>/layout.json exists');

const layout = layoutSchema.parse(JSON.parse(readFormFile('layout.json').toString()));
const fields = Object.entries(layout).map(([key, spot]): Field => ('check' in spot
  ? { key, label: key, type: 'choice', options: [{ value: 'x', label: 'x', pdf: key }] }
  : { key, label: key, pdf: key }));
const sampleAnswers = Object.fromEntries(Object.entries(layout).map(([key, spot]) => [key, 'check' in spot ? 'x' : 'Șț'.repeat(20).slice(0, spot.cells ?? 6)]));
const form: Form = { prepare: [], fileName: () => '', defaults: () => ({}), attachments: () => [], after: () => [], steps: [{ group: '', title: '', sections: [{ fields }] }] };

// The engine's imports have no file extensions, so it needs Vite to load.
const vite = await createServer({ root: join(ROOT, 'packages/importer'), configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, ws: false } });
const { fillPdf } = await vite.ssrLoadModule('@formulare/engine/pdf') as typeof import('@formulare/engine/pdf');
const filledPdf = await fillPdf({ form, title: 'preview', data: sampleAnswers, layout, template: readFormFile('template.pdf'), fontBytes: readFileSync(join(ROOT, 'packages/engine/assets/FormulareSans-Bold.ttf')) });
await vite.close();

const workDir = getWorkDir(formId);
mkdirSync(workDir, { recursive: true });
writeFileSync(join(workDir, 'filled.pdf'), filledPdf);
for (const imageFile of await renderPages(join(workDir, 'filled.pdf'), workDir, { prefix: 'filled' })) console.log(imageFile);

const previewPicturePath = join(getFormDir(formId), 'preview.webp');
if (!existsSync(previewPicturePath)) {
  const firstPage = await (await openPdf(join(getFormDir(formId), 'template.pdf'))).getPage(1);
  const canvas = await renderPage(firstPage, 640 / firstPage.getViewport({ scale: 1 }).width);
  writeFileSync(previewPicturePath, canvas.toBuffer('image/webp', 75));
  console.log(previewPicturePath);
}

/**
 * Reads one of the form's files from packages/forms.
 */
function readFormFile(
  /** The file name inside the form's folder, like "layout.json". */
  fileName: string,
) {
  return readFileSync(join(getFormDir(formId), fileName));
}

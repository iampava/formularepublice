// Writes <out>/<form>-all.pdf with every place in layout.json filled in, to check positions by eye.
// Usage: FORM=<id> OUT=<dir> npx vitest run --dir tools tools/preview.ts --config tools/preview.config.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { test } from 'vitest';
import { fillPdf } from '../src/core/pdf';
import type { Field, Form, Layout } from '../src/core/types';

test('preview', async () => {
  const { FORM, OUT } = process.env;
  if (!FORM || !OUT) throw new Error('Set FORM and OUT');
  const dir = new URL(`../src/forms/${FORM}/`, import.meta.url);
  const layout: Layout = JSON.parse(readFileSync(new URL('layout.json', dir), 'utf8'));
  const fields: Field[] = Object.entries(layout).map(([key, spot]) => ('check' in spot
    ? { key, label: key, type: 'choice', options: [{ value: 'x', label: 'x', pdf: key }] }
    : { key, label: key, pdf: key }));
  const data = Object.fromEntries(Object.entries(layout).map(([key, spot]) => [key, 'check' in spot ? 'x' : 'Șț'.repeat(20).slice(0, spot.cells ?? 6)]));
  const form: Form = { prepare: [], fileName: () => '', defaults: () => ({}), attachments: () => [], after: () => [], steps: [{ group: '', title: '', sections: [{ fields }] }] };
  const pdf = await fillPdf({ form, title: 'preview', data, layout, template: readFileSync(new URL('template.pdf', dir)), fontBytes: readFileSync(new URL('../src/fonts/FormulareSans-Bold.ttf', import.meta.url)) });
  writeFileSync(`${OUT}/${FORM}-all.pdf`, pdf);
});

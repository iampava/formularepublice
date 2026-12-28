// Checks that hold for every form in forms/.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { describe, test } from 'vitest';
import { getAllFields, keepFittingAnswers } from '@formulare/engine/model';
import { fillPdf } from '@formulare/engine/pdf';
import { layoutSchema, metaSchema } from '@formulare/engine/schemas';
import { requireValue } from '@formulare/engine/required';
import { compareText } from '@formulare/engine/sorting';
import { loadForm } from '../load-form';

const root = new URL('../forms/', import.meta.url);
const fontBytes = readFileSync(new URL('../../engine/assets/FormulareSans-Bold.ttf', import.meta.url));

for (const id of readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)) {
  const readFormFile = (name: string) => readFileSync(new URL(`${id}/${name}`, root));
  describe(id, async () => {
    const { form } = requireValue(await loadForm(id), `the form ${id}`);
    const layout = layoutSchema.parse(JSON.parse(readFormFile('layout.json').toString()));
    const meta = metaSchema.parse(JSON.parse(readFormFile('meta.json').toString()));
    const fields = getAllFields(form);

    test('the answers filled in from the start survive a refresh', () => {
      assert.deepEqual(keepFittingAnswers(form, form.defaults()), form.defaults());
    });

    test('every place on the PDF is used exactly once', () => {
      const printedSpots = (form.printed ?? []).map((printedValue) => ('tick' in printedValue ? printedValue.tick : printedValue.pdf));
      const used = [...fields.flatMap((f) => [f.pdf, ...(f.options ?? []).map((o) => o.pdf)]), ...printedSpots].filter((spotName) => typeof spotName === 'string');
      assert.deepEqual([...used, ...(form.unused ?? [])].sort(compareText), Object.keys(layout).sort(compareText));
    });

    test('keys are unique and mirrors point to real questions', () => {
      const keys = fields.map((f) => f.key);
      assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), []);
      for (const f of fields) if (typeof f.mirror?.key === 'string') assert.ok(keys.includes(f.mirror.key), `${f.key} -> ${f.mirror.key}`);
    });

    test('every quick button has answers to fill in', () => {
      for (const f of fields) if (f.type === 'quick') assert.ok(f.set, `${f.key} has no set`);
    });

    test('fills the PDF, keeping its pages and leaving no inputs', async () => {
      const template = readFormFile('template.pdf');
      const out = await PDFDocument.load(await fillPdf({ form, title: meta.title, layout, template, fontBytes, data: form.defaults() }));
      const pages = form.pages?.(form.defaults()).length ?? (await PDFDocument.load(template)).getPageCount();
      assert.equal(out.getPageCount(), pages);
      assert.equal(out.getForm().getFields().length, 0);
    });
  });
}

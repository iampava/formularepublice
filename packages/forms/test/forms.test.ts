// Checks that hold for every form in forms/.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { describe, test } from 'vitest';
import { getAllFields, keepFittingAnswers } from '@formulare/engine/model';
import { fillPdf } from '@formulare/engine/pdf';
import { layoutSchema, metaSchema } from '@formulare/engine/schemas';
import type { Form } from '@formulare/engine/types';
import { compareText } from '@formulare/engine/sorting';

const formsFolderUrl = new URL('../forms/', import.meta.url);
const fontBytes = readFileSync(new URL('../../engine/assets/FormulareSans-Bold.ttf', import.meta.url));

for (const formId of readdirSync(formsFolderUrl, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name)) {
  const readFormFile = (fileName: string) => readFileSync(new URL(`${formId}/${fileName}`, formsFolderUrl));
  describe(formId, async () => {
    const form: Form = (await import(`../forms/${formId}/form.ts`)).default;
    const layout = layoutSchema.parse(JSON.parse(readFormFile('layout.json').toString()));
    const meta = metaSchema.parse(JSON.parse(readFormFile('meta.json').toString()));
    const allFields = getAllFields(form);

    test('the answers filled in from the start survive a refresh', () => {
      assert.deepEqual(keepFittingAnswers(form, form.defaults()), form.defaults());
    });

    test('every place on the PDF is used exactly once', () => {
      const usedPdfNames = allFields.flatMap((field) => [field.pdf, ...(field.options ?? []).map((option) => option.pdf)]).filter((pdfName) => typeof pdfName === 'string');
      assert.deepEqual([...usedPdfNames, ...(form.unused ?? [])].sort(compareText), Object.keys(layout).sort(compareText));
    });

    test('keys are unique and mirrors point to real questions', () => {
      const fieldKeys = allFields.map((field) => field.key);
      assert.deepEqual(fieldKeys.filter((fieldKey, keyIndex) => fieldKeys.indexOf(fieldKey) !== keyIndex), []);
      for (const field of allFields) if (typeof field.mirror?.key === 'string') assert.ok(fieldKeys.includes(field.mirror.key), `${field.key} -> ${field.mirror.key}`);
    });

    test('fills the PDF, keeping its pages and leaving no inputs', async () => {
      const templateBytes = readFormFile('template.pdf');
      const filledPdf = await PDFDocument.load(await fillPdf({ form, title: meta.title, layout, template: templateBytes, fontBytes, data: form.defaults() }));
      const expectedPageCount = form.pages?.(form.defaults()).length ?? (await PDFDocument.load(templateBytes)).getPageCount();
      assert.equal(filledPdf.getPageCount(), expectedPageCount);
      assert.equal(filledPdf.getForm().getFields().length, 0);
    });
  });
}

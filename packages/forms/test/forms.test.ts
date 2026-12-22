// Checks that hold for every form in forms/.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { describe, test } from 'vitest';
import { allFields } from '@formulare/engine/model';
import { fillPdf } from '@formulare/engine/pdf';
import type { Form, Layout, Meta } from '@formulare/engine/types';

const root = new URL('../forms/', import.meta.url);
const fontBytes = readFileSync(new URL('../../engine/assets/FormulareSans-Bold.ttf', import.meta.url));

for (const id of readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)) {
  const file = (name: string) => readFileSync(new URL(`${id}/${name}`, root));
  describe(id, async () => {
    const form: Form = (await import(`../forms/${id}/form.ts`)).default;
    const layout: Layout = JSON.parse(file('layout.json').toString());
    const meta: Meta = JSON.parse(file('meta.json').toString());
    const fields = allFields(form);

    test('meta.json is complete', () => {
      assert.match(meta.slug, /^[a-z0-9-]+$/);
      for (const key of ['title', 'description', 'institution', 'keywords', 'source'] as const) assert.ok(meta[key], key);
      assert.ok(Array.isArray(meta.cities), 'cities');
      assert.ok(meta.seoTitle.length <= 65, `seoTitle is ${meta.seoTitle.length} characters long`);
      assert.ok(meta.about.length && meta.faq.length);
    });

    test('every place on the PDF is used exactly once', () => {
      const used = fields.flatMap((f) => [f.pdf, ...(f.options ?? []).map((o) => o.pdf)]).filter((p) => typeof p === 'string');
      assert.deepEqual([...used, ...(form.unused ?? [])].sort(), Object.keys(layout).sort());
    });

    test('keys are unique and mirrors point to real questions', () => {
      const keys = fields.map((f) => f.key);
      assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), []);
      for (const f of fields) if (typeof f.mirror?.key === 'string') assert.ok(keys.includes(f.mirror.key), `${f.key} -> ${f.mirror.key}`);
    });

    test('fills the PDF, keeping its pages and leaving no inputs', async () => {
      const template = file('template.pdf');
      const out = await PDFDocument.load(await fillPdf({ form, title: meta.title, layout, template, fontBytes, data: form.defaults() }));
      const pages = form.pages?.(form.defaults()).length ?? (await PDFDocument.load(template)).getPageCount();
      assert.equal(out.getPageCount(), pages);
      assert.equal(out.getForm().getFields().length, 0);
    });
  });
}

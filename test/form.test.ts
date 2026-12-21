import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import form from '../src/forms/indemnizatie-crestere-copil/form';
import { allFields, answer, errorFor, isVisible, resolve } from '../src/core/model';
import { planMarks, fillPdf } from '../src/core/pdf';
import { PDFDocument } from 'pdf-lib';
import type { Data } from '../src/core/types';
import * as v from '../src/core/validators';

const dir = new URL('../src/forms/indemnizatie-crestere-copil/', import.meta.url);
const layout = JSON.parse(readFileSync(new URL('layout.json', dir), 'utf8'));
const field = (key: string) => allFields(form).find((f) => f.key === key)!;
const textAt = (data: Data, target: string) => planMarks(form, data).find((m) => m.target === target)?.text;

test('every PDF field is mapped exactly once', () => {
  const used = allFields(form).flatMap((f) => [f.pdf, ...(f.options ?? []).map((o) => o.pdf)]).filter((p) => typeof p === 'string');
  assert.deepEqual([...used].sort(), Object.keys(layout).sort());
});

test('question keys are unique', () => {
  const keys = allFields(form).map((f) => f.key);
  assert.equal(new Set(keys).size, keys.length);
});

test('mirrors point to existing questions', () => {
  const keys = new Set(allFields(form).map((f) => f.key));
  for (const f of allFields(form)) if (typeof f.mirror?.key === 'string') assert.ok(keys.has(f.mirror.key), `${f.key} -> ${f.mirror.key}`);
});

test('validators', () => {
  assert.equal(v.cnp('1800101221144'), '');
  assert.notEqual(v.cnp('1800101221145'), '');
  assert.equal(v.iban('RO49 AAAA 1B31 0075 9384 0000'), '');
  assert.notEqual(v.iban('RO48AAAA1B31007593840000'), '');
  assert.equal(v.phone('0722 123 456'), '');
  assert.notEqual(v.phone('0722'), '');
});

test('dates, addresses and hidden answers reach the PDF correctly', () => {
  const data = { ...form.defaults(), a_data: '2021-03-09', a2_str: 'Ștefan cel Mare', z2_str: 'nu trebuie să apară', altParinte: 'nu' };
  assert.equal(textAt(data, 'Text8'), '090321');
  assert.equal(textAt(data, 'Text19'), 'ȘTEFAN CEL MARE'); // A4 follows A2
  assert.equal(textAt(data, 'Text118'), undefined);
  assert.equal(textAt({ ...data, a_same: false, a4_str: 'Alta' }, 'Text19'), 'ALTA');
  assert.equal(textAt({ ...data, altParinte: 'da', z_caSolicitant: true }, 'Text126'), 'ȘTEFAN CEL MARE'); // A3 -> A2 -> applicant
});

test('chapter C: empty, copied or filled in', () => {
  const data = { ...form.defaults(), a_nume: 'Popescu', a2_str: 'Unu', c_nume: 'Ionescu', c2_str: 'Doi' };
  assert.equal(textAt({ ...data, calitate: 'indreptatit' }, 'Text29'), undefined);
  const copied = { ...data, calitate: 'indreptatit', copiazaC: true };
  assert.equal(textAt(copied, 'Text29'), 'POPESCU');
  assert.equal(textAt(copied, 'Text48'), 'UNU');
  assert.ok(planMarks(form, copied).some((m) => m.target === 'Check Box8'));
  const mandatar = { ...data, calitate: 'mandatar', copiazaC: true };
  assert.equal(textAt(mandatar, 'Text29'), 'IONESCU');
  assert.equal(textAt(mandatar, 'Text48'), 'DOI');
});

const withChecksum = (c: string) => [...'0123456789'].map((x) => c + x).find((x) => !v.cnp(x))!;

test('one tap fills the 12 months before the newest child was born', () => {
  const quick = field('d_ro_12');
  const data = { nrCopii: '1', d_lucrat: 'da', d_unde: ['ro'], copil1_cnp: withChecksum('524022922001') };
  assert.ok(isVisible(quick, data));
  assert.deepEqual(quick.set!(data), { d_ro_de: '2023-03-01', d_ro_pana: '2024-02-28' });
  assert.ok(!isVisible(quick, { ...data, copil1_cnp: '' }));
});

test('the "rare situations" checklist answers the Nu/Da pairs', () => {
  const ticks = (data: Data) => planMarks(form, { ...form.defaults(), calitate: 'indreptatit', ...data }).filter((m) => m.tick).map((m) => String(m.target).replace('Check Box', ''));
  const pairs = ['3', '4', '29', '30', '89', '90', '91', '92', '93'];
  const only = (t: string[]) => t.filter((x) => pairs.includes(x)).sort();
  assert.deepEqual(only(ticks({})), []); // unanswered: nothing is declared
  assert.ok(!ticks({ rare: ['niciuna'] }).includes('10')); // chapter C stays empty
  assert.ok(ticks({ rare: ['niciuna'], copiazaC: true }).includes('10'));
  assert.deepEqual(only(ticks({ rare: ['niciuna'] })), ['29', '3', '89', '91', '93']);
  assert.deepEqual(only(ticks({ rare: ['afara', 'munca', 'primit', 'asistent', 'art42'] })), ['30', '4', '90', '92']);
});

test('the address abroad goes to the right person', () => {
  const abroad = { rare: ['afara'], r_afaraLoc: 'Torino', a_afara: 'da', a_n_afaraLoc: 'Paris' };
  assert.equal(textAt({ calitate: 'indreptatit', ...abroad }, 'Text17'), 'TORINO');
  assert.equal(textAt({ calitate: 'indreptatit', ...abroad }, 'Text46'), undefined);
  assert.equal(textAt({ calitate: 'mandatar', ...abroad }, 'Text17'), 'PARIS');
  assert.equal(textAt({ calitate: 'mandatar', ...abroad }, 'Text46'), 'TORINO');
});

test('suggestions follow the source until the user changes them', () => {
  let data: Data = { ...form.defaults(), calitate: 'indreptatit' };
  data = answer(field('a_nume'), 'Pop', data);
  data = answer(field('a_nume'), 'Popa', data);
  assert.equal(data.copil1_nume, 'Popa');
  data = answer(field('copil1_nume'), 'Ionescu', data);
  data = answer(field('a_nume'), 'Popescu', data);
  assert.equal(data.copil1_nume, 'Ionescu');
  data = answer(field('iban'), 'RO49 BTRL 1B31 0075 9384 0000', data);
  assert.equal(data.banca, 'Banca Transilvania');
});

test('impossible or half-typed dates are caught and never printed', () => {
  assert.notEqual(v.date('2024-02-30'), '');
  assert.equal(textAt({ ...form.defaults(), a_data: '05.03' }, 'Text8'), undefined);
});

test('a period cannot end before it starts', () => {
  const data = { d_lucrat: 'da', d_unde: ['ro'], d_ro_de: '2024-05-01', d_ro_pana: '2024-04-01' };
  assert.match(errorFor(field('d_ro_pana'), data), /înaintea/);
  assert.equal(resolve(form, field('d_ue_de'), { ...data, d_ue_de: '2020-01-01' }), undefined);
});

test('produces a six-page PDF without leftover inputs', async () => {
  const bytes = await fillPdf({
    form, layout, data: { ...form.defaults(), a_nume: 'Țîrțăună' },
    template: readFileSync(new URL('template.pdf', dir)),
    fontBytes: readFileSync(new URL('../src/fonts/FormulareSans-Bold.ttf', import.meta.url)),
  });
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 6);
  assert.equal(doc.getForm().getFields().length, 0);
});

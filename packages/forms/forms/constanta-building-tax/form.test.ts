// The shared questions are tested in ../bucharest-s5-building-tax/form.test.ts.
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import { requireValue } from '@formulare/engine/required';
import { loadForm } from '../../load-form';

const { form } = requireValue(await loadForm('constanta-building-tax'), 'the form constanta-building-tax');

const getTextAt = (data: Data, target: string) => planMarks(form, data).find((m) => m.target === target)?.text;

test('even the longest list of papers fits on the six lines', () => {
  const papers = ['reception', 'building', 'plan', 'ids', 'mandate', 'exemption'];
  assert.equal(getTextAt({ origin: 'built', represented: true, exempt: 'yes', papers }, 'paper6'), 'ACTE PENTRU SCUTIRE/REDUCERE');
  assert.deepEqual(form.attachments({ origin: 'built' }).length, 4);
});

test('the home is in Constanța', () => {
  const data = { kind: 'house', home_street: 'Mării', home_number: '1', coowners: '0', owner1_lives: 'home', owner1_mail: 'own' };
  assert.deepEqual([getTextAt(data, 'owner1_city'), getTextAt(data, 'owner1_county'), getTextAt(data, 'owner1_mail_city')], ['CONSTANȚA', 'CONSTANȚA', 'CONSTANȚA']);
});

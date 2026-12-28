import assert from 'node:assert/strict';
import { test } from 'vitest';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import { requireValue } from '@formulare/engine/required';
import { loadForm } from '../../load-form';

const { form } = requireValue(await loadForm('iasi-youth-housing'), 'the form iasi-youth-housing');

const single: Data = { ...form.defaults(), applicant_name: 'Ana Popescu', applicant_cnp: '2900101221144', married: 'no', papers: ['identity', 'workContract'] };
const married: Data = { ...single, married: 'yes', spouse_name: 'Ion Popescu', papers: ['identity', 'spouseIdentity', 'marriage'] };
const getTextAt = (data: Data, target: string) => planMarks(form, data).find((m) => m.target === target)?.text;

test('the applicant is always on the first row', () => {
  assert.equal(getTextAt(married, 'applicant_name'), 'ANA POPESCU');
  assert.equal(getTextAt(married, 'spouse_name'), 'ION POPESCU');
});

test('nothing about a spouse is written for someone who is not married', () => {
  const data = { ...married, married: 'no' };
  assert.equal(getTextAt(data, 'spouse_name'), undefined);
  assert.equal(getTextAt(data, 'paper_spouseIdentity'), 'NU');
  assert.equal(getTextAt(data, 'paper_identity'), 'DA');
});

test('ticks that no longer apply do not count as an answer', () => {
  assert.equal(getTextAt({ ...single, papers: ['marriage'] }, 'paper_identity'), undefined);
});

import assert from 'node:assert/strict';
import { test } from 'vitest';
import { isVisible } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import { compareText } from '@formulare/engine/sorting';
import { getFieldByKey } from '../../test/fields';
import { requireValue } from '@formulare/engine/required';
import { loadForm } from '../../load-form';

const { form } = requireValue(await loadForm('tax-clearance-certificate'), 'the form tax-clearance-certificate');

const typical: Data = {
  ...form.defaults(), name: 'Ana Popescu', cnp: '2900101221144', taxpayer_county: 'Iași', taxpayer_city: 'Iași',
  extras: ['none'], situations: ['none'], signingDate: '2026-03-05',
};
const getTextAt = (data: Data, target: string) => planMarks(form, data).find((m) => m.target === target)?.text;
const getTicks = (data: Data) => planMarks(form, data).filter((m) => m.tick).map((m) => String(m.target)).sort(compareText);

test('nothing is ticked until the user answers', () => {
  assert.deepEqual(getTicks(form.defaults()), []);
});

test('the extras checklist answers all three yes/no requests on paper', () => {
  assert.deepEqual(getTicks(typical), ['breakdown_no', 'grants_no', 'receivables_no']);
  assert.deepEqual(getTicks({ ...typical, extras: ['grants', 'status'] }), ['breakdown_no', 'grants_yes', 'receivables_no']);
});

test('details of unticked situations stay off the paper', () => {
  const data = { ...typical, debt1_name: 'Impozit', businessId: '123', authority1_name: 'Primăria', statusDetails: 'Text' };
  for (const place of ['debt1_name', 'taxpayer_business_id', 'authority1_name', 'status_details']) assert.equal(getTextAt(data, place), undefined, place);
  const ticked = { ...data, extras: ['receivables', 'status'], situations: ['business', 'debts', 'deregistration'] };
  assert.equal(getTextAt(ticked, 'debt1_name'), 'IMPOZIT');
  assert.equal(getTextAt(ticked, 'taxpayer_business_id'), 'CIF 123');
  assert.equal(getTextAt(ticked, 'authority1_name'), 'PRIMĂRIA');
  assert.ok(getTicks(ticked).includes('deregistration_box'));
});

test('the person who submits the request signs it', () => {
  const data = { ...typical, representativeName: 'Ion Ionescu', representative_county: 'București' };
  assert.equal(getTextAt(data, 'signer_name'), 'ANA POPESCU');
  assert.equal(getTextAt(data, 'representative_city'), undefined);
  assert.ok(!getTicks(data).includes('representative_box'));
  const represented = { ...data, represented: true };
  assert.equal(getTextAt(represented, 'signer_name'), 'ION IONESCU');
  assert.equal(getTextAt(represented, 'taxpayer_name'), 'ANA POPESCU');
  assert.equal(getTextAt(represented, 'representative_city'), 'BUCUREȘTI');
  assert.ok(getTicks(represented).includes('representative_box'));
});

test('in Bucharest only the sector is asked', () => {
  const data = { ...typical, taxpayer_county: 'București', taxpayer_city: '' };
  const isFieldVisible = (key: string) => isVisible(getFieldByKey(form, key), data);
  assert.equal(isFieldVisible('taxpayer_city'), false);
  assert.equal(isFieldVisible('taxpayer_sector'), true);
  assert.equal(getTextAt(data, 'taxpayer_city'), 'BUCUREȘTI');
});

test('the signing date is split into day, month and year', () => {
  assert.deepEqual(['signing_day', 'signing_month', 'signing_year'].map((p) => getTextAt(typical, p)), ['05', '03', '2026']);
  assert.equal(getTextAt({ ...typical, signingDate: '05.03' }, 'signing_day'), undefined);
});

test('a NIF replaces the CNP', () => {
  assert.equal(getTextAt(typical, 'taxpayer_id'), typical.cnp);
  assert.equal(getTextAt({ ...typical, hasNif: true, nif: '9000000000000' }, 'taxpayer_id'), '9000000000000');
});

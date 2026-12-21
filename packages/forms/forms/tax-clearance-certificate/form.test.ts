import assert from 'node:assert/strict';
import { test } from 'vitest';
import { allFields, isVisible } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form from './form';

const typical: Data = {
  ...form.defaults(), name: 'Ana Popescu', cnp: '2900101221144', taxpayer_county: 'Iași', taxpayer_city: 'Iași',
  extras: ['none'], situations: ['none'], signingDate: '2026-03-05',
};
const textAt = (data: Data, target: string) => planMarks(form, data).find((m) => m.target === target)?.text;
const ticks = (data: Data) => planMarks(form, data).filter((m) => m.tick).map((m) => m.target).sort();

test('nothing is ticked until the user answers', () => {
  assert.deepEqual(ticks(form.defaults()), []);
});

test('the extras checklist answers all three yes/no requests on paper', () => {
  assert.deepEqual(ticks(typical), ['breakdown_no', 'grants_no', 'receivables_no']);
  assert.deepEqual(ticks({ ...typical, extras: ['grants', 'status'] }), ['breakdown_no', 'grants_yes', 'receivables_no']);
});

test('details of unticked situations stay off the paper', () => {
  const data = { ...typical, debt1_name: 'Impozit', businessId: '123', authority1_name: 'Primăria', statusDetails: 'Text' };
  for (const place of ['debt1_name', 'taxpayer_business_id', 'authority1_name', 'status_details']) assert.equal(textAt(data, place), undefined, place);
  const ticked = { ...data, extras: ['receivables', 'status'], situations: ['business', 'debts', 'deregistration'] };
  assert.equal(textAt(ticked, 'debt1_name'), 'IMPOZIT');
  assert.equal(textAt(ticked, 'taxpayer_business_id'), 'CIF 123');
  assert.equal(textAt(ticked, 'authority1_name'), 'PRIMĂRIA');
  assert.ok(ticks(ticked).includes('deregistration_box'));
});

test('the person who submits the request signs it', () => {
  const data = { ...typical, representativeName: 'Ion Ionescu', representative_county: 'București' };
  assert.equal(textAt(data, 'signer_name'), 'ANA POPESCU');
  assert.equal(textAt(data, 'representative_city'), undefined);
  assert.ok(!ticks(data).includes('representative_box'));
  const represented = { ...data, represented: true };
  assert.equal(textAt(represented, 'signer_name'), 'ION IONESCU');
  assert.equal(textAt(represented, 'taxpayer_name'), 'ANA POPESCU');
  assert.equal(textAt(represented, 'representative_city'), 'BUCUREȘTI');
  assert.ok(ticks(represented).includes('representative_box'));
});

test('in Bucharest only the sector is asked', () => {
  const data = { ...typical, taxpayer_county: 'București', taxpayer_city: '' };
  const visible = (key: string) => isVisible(allFields(form).find((f) => f.key === key)!, data);
  assert.equal(visible('taxpayer_city'), false);
  assert.equal(visible('taxpayer_sector'), true);
  assert.equal(textAt(data, 'taxpayer_city'), 'BUCUREȘTI');
});

test('the signing date is split into day, month and year', () => {
  assert.deepEqual(['signing_day', 'signing_month', 'signing_year'].map((p) => textAt(typical, p)), ['05', '03', '2026']);
  assert.equal(textAt({ ...typical, signingDate: '05.03' }, 'signing_day'), undefined);
});

test('a NIF replaces the CNP', () => {
  assert.equal(textAt(typical, 'taxpayer_id'), typical.cnp);
  assert.equal(textAt({ ...typical, hasNif: true, nif: '9000000000000' }, 'taxpayer_id'), '9000000000000');
});

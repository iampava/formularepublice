import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getAllFields, isVisible } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form from './form';
import { compareText } from '@formulare/engine/sorting';

const typicalAnswers: Data = {
  ...form.defaults(), name: 'Ana Popescu', cnp: '2900101221144', taxpayer_county: 'Iași', taxpayer_city: 'Iași',
  extras: ['none'], situations: ['none'], signingDate: '2026-03-05',
};
const getTextAt = (answers: Data, target: string) => planMarks(form, answers).find((mark) => mark.target === target)?.text;
const getTicks = (answers: Data) => planMarks(form, answers).filter((mark) => mark.tick).map((mark) => String(mark.target)).sort(compareText);

test('nothing is ticked until the user answers', () => {
  assert.deepEqual(getTicks(form.defaults()), []);
});

test('the extras checklist answers all three yes/no requests on paper', () => {
  assert.deepEqual(getTicks(typicalAnswers), ['breakdown_no', 'grants_no', 'receivables_no']);
  assert.deepEqual(getTicks({ ...typicalAnswers, extras: ['grants', 'status'] }), ['breakdown_no', 'grants_yes', 'receivables_no']);
});

test('details of unticked situations stay off the paper', () => {
  const untickedAnswers = { ...typicalAnswers, debt1_name: 'Impozit', businessId: '123', authority1_name: 'Primăria', statusDetails: 'Text' };
  for (const pdfName of ['debt1_name', 'taxpayer_business_id', 'authority1_name', 'status_details']) assert.equal(getTextAt(untickedAnswers, pdfName), undefined, pdfName);
  const tickedAnswers = { ...untickedAnswers, extras: ['receivables', 'status'], situations: ['business', 'debts', 'deregistration'] };
  assert.equal(getTextAt(tickedAnswers, 'debt1_name'), 'IMPOZIT');
  assert.equal(getTextAt(tickedAnswers, 'taxpayer_business_id'), 'CIF 123');
  assert.equal(getTextAt(tickedAnswers, 'authority1_name'), 'PRIMĂRIA');
  assert.ok(getTicks(tickedAnswers).includes('deregistration_box'));
});

test('the person who submits the request signs it', () => {
  const representativeAnswers = { ...typicalAnswers, representativeName: 'Ion Ionescu', representative_county: 'București' };
  assert.equal(getTextAt(representativeAnswers, 'signer_name'), 'ANA POPESCU');
  assert.equal(getTextAt(representativeAnswers, 'representative_city'), undefined);
  assert.ok(!getTicks(representativeAnswers).includes('representative_box'));
  const representedAnswers = { ...representativeAnswers, represented: true };
  assert.equal(getTextAt(representedAnswers, 'signer_name'), 'ION IONESCU');
  assert.equal(getTextAt(representedAnswers, 'taxpayer_name'), 'ANA POPESCU');
  assert.equal(getTextAt(representedAnswers, 'representative_city'), 'BUCUREȘTI');
  assert.ok(getTicks(representedAnswers).includes('representative_box'));
});

test('in Bucharest only the sector is asked', () => {
  const bucharestAnswers = { ...typicalAnswers, taxpayer_county: 'București', taxpayer_city: '' };
  const isFieldVisible = (key: string) => isVisible(getAllFields(form).find((field) => field.key === key)!, bucharestAnswers);
  assert.equal(isFieldVisible('taxpayer_city'), false);
  assert.equal(isFieldVisible('taxpayer_sector'), true);
  assert.equal(getTextAt(bucharestAnswers, 'taxpayer_city'), 'BUCUREȘTI');
});

test('the signing date is split into day, month and year', () => {
  assert.deepEqual(['signing_day', 'signing_month', 'signing_year'].map((pdfName) => getTextAt(typicalAnswers, pdfName)), ['05', '03', '2026']);
  assert.equal(getTextAt({ ...typicalAnswers, signingDate: '05.03' }, 'signing_day'), undefined);
});

test('a NIF replaces the CNP', () => {
  assert.equal(getTextAt(typicalAnswers, 'taxpayer_id'), typicalAnswers.cnp);
  assert.equal(getTextAt({ ...typicalAnswers, hasNif: true, nif: '9000000000000' }, 'taxpayer_id'), '9000000000000');
});

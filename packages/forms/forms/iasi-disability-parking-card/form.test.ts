import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getAllFields, isVisible } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form from './form';

const createDetails = (personKey: string, name: string) => ({ [`${personKey}_name`]: name, [`${personKey}_street`]: 'Florilor', [`${personKey}_number`]: '12' });
const selfAnswers: Data = {
  ...form.defaults(), applyingFor: 'self', ...createDetails('self', 'Ana Popescu'), self_cnp: '2900101221144',
  self_certificateNumber: '1234', self_certificateDate: '2025-03-05',
};
const otherAnswers: Data = {
  ...selfAnswers, applyingFor: 'other', ...createDetails('person', 'Matei Popescu'), ...createDetails('representative', 'Ion Popescu'),
  representative_street: 'Bulevardul Independenței', representative_sameAddress: 'no', act: 'Procură',
};
const getTextAt = (answers: Data, target: string) => planMarks(form, answers).find((mark) => mark.target === target)?.text;

test('only the date is written before the user answers', () => {
  assert.deepEqual(planMarks(form, form.defaults()).map((mark) => mark.target), ['signing_date']);
});

test('section II stays empty when people apply for themselves', () => {
  const pdfNames = planMarks(form, { ...otherAnswers, applyingFor: 'self' }).map((mark) => String(mark.target));
  assert.deepEqual(pdfNames.filter((pdfName) => pdfName.startsWith('representative')), []);
  assert.equal(getTextAt(selfAnswers, 'person_name'), 'ANA POPESCU');
});

test('applying for someone else puts each person in their own section', () => {
  assert.equal(getTextAt(otherAnswers, 'person_name'), 'MATEI POPESCU');
  assert.equal(getTextAt(otherAnswers, 'representative_name'), 'ION POPESCU');
  assert.equal(getTextAt(otherAnswers, 'person_cnp'), undefined);
});

test('the shared address is asked once and written twice', () => {
  const sharedAddressAnswers = { ...otherAnswers, representative_sameAddress: 'yes' };
  assert.equal(getTextAt(sharedAddressAnswers, 'representative_street'), 'FLORILOR');
  assert.equal(isVisible(getAllFields(form).find((field) => field.key === 'representative_street')!, sharedAddressAnswers), false);
  assert.equal(getTextAt({ ...otherAnswers, representative_sameAddress: undefined }, 'representative_street'), undefined);
});

test('answers too long for their line move to a note', () => {
  assert.equal(getTextAt(otherAnswers, 'representative_street'), '*');
  assert.equal(getTextAt(otherAnswers, 'representative_address_note'), '* STR. BULEVARDUL INDEPENDENȚEI');
  assert.equal(getTextAt(otherAnswers, 'person_address_note'), undefined);
  assert.equal(getTextAt(otherAnswers, 'representative_act'), 'PROCURĂ');
  const longActAnswers = { ...otherAnswers, act: 'Hotărâre judecătorească nr. 12/2024', actValidity: 'permanent' };
  assert.equal(getTextAt(longActAnswers, 'representative_act'), '*');
  assert.equal(getTextAt(longActAnswers, 'representative_act_note'), '* ACTUL: HOTĂRÂRE JUDECĂTOREASCĂ NR. 12/2024, VALABIL: PERMANENT');
});

test('the certificate is written as number / series / date', () => {
  assert.equal(getTextAt(selfAnswers, 'certificate'), '1234 / - / 05.03.2025');
  assert.equal(getTextAt({ ...selfAnswers, self_certificateSeries: 'IS' }, 'certificate'), '1234 / IS / 05.03.2025');
});

test('in Bucharest the sector replaces the county', () => {
  const bucharestAnswers = { ...selfAnswers, self_county: 'București', self_sector: '3' };
  assert.equal(getTextAt(bucharestAnswers, 'person_city'), 'BUCUREȘTI');
  assert.equal(getTextAt(bucharestAnswers, 'person_county'), 'SECTOR 3');
  assert.equal(isVisible(getAllFields(form).find((field) => field.key === 'self_city')!, bucharestAnswers), false);
});

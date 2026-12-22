import assert from 'node:assert/strict';
import { test } from 'vitest';
import { allFields, isVisible } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form from './form';

const details = (who: string, name: string) => ({ [`${who}_name`]: name, [`${who}_street`]: 'Florilor', [`${who}_number`]: '12' });
const self: Data = {
  ...form.defaults(), applyingFor: 'self', ...details('self', 'Ana Popescu'), self_cnp: '2900101221144',
  self_certificateNumber: '1234', self_certificateDate: '2025-03-05',
};
const other: Data = {
  ...self, applyingFor: 'other', ...details('person', 'Matei Popescu'), ...details('representative', 'Ion Popescu'),
  representative_street: 'Bulevardul Independenței', representative_sameAddress: 'no', act: 'Procură',
};
const textAt = (data: Data, target: string) => planMarks(form, data).find((m) => m.target === target)?.text;

test('only the date is written before the user answers', () => {
  assert.deepEqual(planMarks(form, form.defaults()).map((m) => m.target), ['signing_date']);
});

test('section II stays empty when people apply for themselves', () => {
  const targets = planMarks(form, { ...other, applyingFor: 'self' }).map((m) => String(m.target));
  assert.deepEqual(targets.filter((t) => t.startsWith('representative')), []);
  assert.equal(textAt(self, 'person_name'), 'ANA POPESCU');
});

test('applying for someone else puts each person in their own section', () => {
  assert.equal(textAt(other, 'person_name'), 'MATEI POPESCU');
  assert.equal(textAt(other, 'representative_name'), 'ION POPESCU');
  assert.equal(textAt(other, 'person_cnp'), undefined);
});

test('the shared address is asked once and written twice', () => {
  const data = { ...other, representative_sameAddress: 'yes' };
  assert.equal(textAt(data, 'representative_street'), 'FLORILOR');
  assert.equal(isVisible(allFields(form).find((f) => f.key === 'representative_street')!, data), false);
  assert.equal(textAt({ ...other, representative_sameAddress: undefined }, 'representative_street'), undefined);
});

test('answers too long for their line move to a note', () => {
  assert.equal(textAt(other, 'representative_street'), '*');
  assert.equal(textAt(other, 'representative_address_note'), '* STR. BULEVARDUL INDEPENDENȚEI');
  assert.equal(textAt(other, 'person_address_note'), undefined);
  assert.equal(textAt(other, 'representative_act'), 'PROCURĂ');
  const long = { ...other, act: 'Hotărâre judecătorească nr. 12/2024', actValidity: 'permanent' };
  assert.equal(textAt(long, 'representative_act'), '*');
  assert.equal(textAt(long, 'representative_act_note'), '* ACTUL: HOTĂRÂRE JUDECĂTOREASCĂ NR. 12/2024, VALABIL: PERMANENT');
});

test('the certificate is written as number / series / date', () => {
  assert.equal(textAt(self, 'certificate'), '1234 / - / 05.03.2025');
  assert.equal(textAt({ ...self, self_certificateSeries: 'IS' }, 'certificate'), '1234 / IS / 05.03.2025');
});

test('in Bucharest the sector replaces the county', () => {
  const data = { ...self, self_county: 'București', self_sector: '3' };
  assert.equal(textAt(data, 'person_city'), 'BUCUREȘTI');
  assert.equal(textAt(data, 'person_county'), 'SECTOR 3');
  assert.equal(isVisible(allFields(form).find((f) => f.key === 'self_city')!, data), false);
});

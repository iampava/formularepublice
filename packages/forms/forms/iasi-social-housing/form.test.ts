import assert from 'node:assert/strict';
import { test } from 'vitest';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import { requireValue } from '@formulare/engine/required';
import { loadForm } from '../../load-form';

const { form } = requireValue(await loadForm('iasi-social-housing'), 'the form iasi-social-housing');

const WOMAN = '2900101221144';
const MAN = '1900101221141';
const single: Data = {
  ...form.defaults(), applicant_name: 'Ana Popescu', applicant_cnp: WOMAN, applicant_county: 'Iași', applicant_city: 'Iași', applicant_street: 'Lungă',
  married: 'no', papers: ['identity'], signedOn: '2026-03-05',
};
const married: Data = { ...single, married: 'yes', spouse_name: 'Ion Popescu', spouse_cnp: MAN };
const getTextAt = (data: Data, target: string) => planMarks(form, data).find((m) => m.target === target)?.text;

test('a woman is written at "Subsemnata", a man at "Subsemnatul", whoever applies', () => {
  assert.equal(getTextAt(single, 'woman_name'), 'ANA POPESCU');
  assert.equal(getTextAt(single, 'man_name'), undefined);
  assert.equal(getTextAt(married, 'man_name'), 'ION POPESCU');
  const manApplies = { ...married, applicant_cnp: MAN, spouse_cnp: WOMAN };
  assert.equal(getTextAt(manApplies, 'man_name'), 'ANA POPESCU');
  assert.equal(getTextAt(manApplies, 'woman_name'), 'ION POPESCU');
});

test('a CNP that does not tell falls back to the spouse, then to the first row', () => {
  assert.equal(getTextAt({ ...married, applicant_cnp: '9' }, 'woman_name'), 'ANA POPESCU');
  assert.equal(getTextAt({ ...single, applicant_cnp: '9' }, 'man_name'), 'ANA POPESCU');
});

test('the address of the spouse is copied only while it is the same', () => {
  assert.equal(getTextAt(married, 'man_street'), 'LUNGĂ');
  const apart = { ...married, spouse_sameAddress: false, spouse_county: 'București', spouse_city: 'ascuns', spouse_sector: '3' };
  assert.equal(getTextAt(apart, 'man_street'), undefined);
  assert.equal(getTextAt(apart, 'man_city'), 'SECTOR 3');
  assert.equal(getTextAt(apart, 'woman_street'), 'LUNGĂ');
});

test('papers get DA or NU only after the checklist is answered', () => {
  assert.ok(!planMarks(form, { ...single, papers: null }).some((m) => String(m.target).startsWith('paper_')));
  assert.equal(getTextAt(single, 'paper_identity'), 'DA');
  assert.equal(getTextAt(single, 'paper_divorce'), 'NU');
  assert.equal(getTextAt({ ...single, papers: ['none'] }, 'paper_identity'), 'NU');
});

test('the date fills eight positions', () => assert.equal(getTextAt(single, 'signingDate'), '05032026'));

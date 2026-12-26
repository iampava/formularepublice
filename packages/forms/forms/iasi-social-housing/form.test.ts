import assert from 'node:assert/strict';
import { test } from 'vitest';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form from './form';

const WOMAN_CNP = '2900101221144';
const MAN_CNP = '1900101221141';
const singleAnswers: Data = {
  ...form.defaults(), applicant_name: 'Ana Popescu', applicant_cnp: WOMAN_CNP, applicant_county: 'Iași', applicant_city: 'Iași', applicant_street: 'Lungă',
  married: 'no', papers: ['identity'], signedOn: '2026-03-05',
};
const marriedAnswers: Data = { ...singleAnswers, married: 'yes', spouse_name: 'Ion Popescu', spouse_cnp: MAN_CNP };
const getTextAt = (answers: Data, target: string) => planMarks(form, answers).find((mark) => mark.target === target)?.text;

test('a woman is written at "Subsemnata", a man at "Subsemnatul", whoever applies', () => {
  assert.equal(getTextAt(singleAnswers, 'woman_name'), 'ANA POPESCU');
  assert.equal(getTextAt(singleAnswers, 'man_name'), undefined);
  assert.equal(getTextAt(marriedAnswers, 'man_name'), 'ION POPESCU');
  const manAppliesAnswers = { ...marriedAnswers, applicant_cnp: MAN_CNP, spouse_cnp: WOMAN_CNP };
  assert.equal(getTextAt(manAppliesAnswers, 'man_name'), 'ANA POPESCU');
  assert.equal(getTextAt(manAppliesAnswers, 'woman_name'), 'ION POPESCU');
});

test('a CNP that does not tell falls back to the spouse, then to the first row', () => {
  assert.equal(getTextAt({ ...marriedAnswers, applicant_cnp: '9' }, 'woman_name'), 'ANA POPESCU');
  assert.equal(getTextAt({ ...singleAnswers, applicant_cnp: '9' }, 'man_name'), 'ANA POPESCU');
});

test('the address of the spouse is copied only while it is the same', () => {
  assert.equal(getTextAt(marriedAnswers, 'man_street'), 'LUNGĂ');
  const apartAnswers = { ...marriedAnswers, spouse_sameAddress: false, spouse_county: 'București', spouse_city: 'ascuns', spouse_sector: '3' };
  assert.equal(getTextAt(apartAnswers, 'man_street'), undefined);
  assert.equal(getTextAt(apartAnswers, 'man_city'), 'SECTOR 3');
  assert.equal(getTextAt(apartAnswers, 'woman_street'), 'LUNGĂ');
});

test('papers get DA or NU only after the checklist is answered', () => {
  assert.ok(!planMarks(form, { ...singleAnswers, papers: undefined }).some((mark) => String(mark.target).startsWith('paper_')));
  assert.equal(getTextAt(singleAnswers, 'paper_identity'), 'DA');
  assert.equal(getTextAt(singleAnswers, 'paper_divorce'), 'NU');
  assert.equal(getTextAt({ ...singleAnswers, papers: ['none'] }, 'paper_identity'), 'NU');
});

test('the date fills eight positions', () => assert.equal(getTextAt(singleAnswers, 'signingDate'), '05032026'));

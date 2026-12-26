import assert from 'node:assert/strict';
import { test } from 'vitest';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form from './form';

const singleAnswers: Data = { ...form.defaults(), applicant_name: 'Ana Popescu', applicant_cnp: '2900101221144', married: 'no', papers: ['identity', 'workContract'] };
const marriedAnswers: Data = { ...singleAnswers, married: 'yes', spouse_name: 'Ion Popescu', papers: ['identity', 'spouseIdentity', 'marriage'] };
const getTextAt = (answers: Data, target: string) => planMarks(form, answers).find((mark) => mark.target === target)?.text;

test('the applicant is always on the first row', () => {
  assert.equal(getTextAt(marriedAnswers, 'applicant_name'), 'ANA POPESCU');
  assert.equal(getTextAt(marriedAnswers, 'spouse_name'), 'ION POPESCU');
});

test('nothing about a spouse is written or listed for someone who is not married', () => {
  const unmarriedAnswers = { ...marriedAnswers, married: 'no' };
  assert.equal(getTextAt(unmarriedAnswers, 'spouse_name'), undefined);
  assert.equal(getTextAt(unmarriedAnswers, 'paper_spouseIdentity'), 'NU');
  assert.equal(getTextAt(unmarriedAnswers, 'paper_identity'), 'DA');
  assert.ok(!form.attachments(unmarriedAnswers).some((attachment) => /soțului sau al soției|căsătorie/.test(attachment)));
  assert.equal(form.attachments(marriedAnswers).length, form.attachments(unmarriedAnswers).length + 3);
});

test('ticks that no longer apply do not count as an answer', () => {
  assert.equal(getTextAt({ ...singleAnswers, papers: ['marriage'] }, 'paper_identity'), undefined);
});

test('the divorce ruling is needed only where applicable', () => {
  assert.ok(form.attachments(singleAnswers).some((attachment) => attachment.startsWith('Dacă este cazul: ')));
  assert.ok(form.attachments({ ...singleAnswers, papers: ['divorce'] }).includes('Sentința definitivă și irevocabilă de divorț'));
});

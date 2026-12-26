import assert from 'node:assert/strict';
import { test } from 'vitest';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form from './form';
import { compareText } from '@formulare/engine/sorting';

const createFullAnswers = (answers: Data): Data => ({ ...form.defaults(), personName: 'Maria Popescu', ...answers });
const getStruckWords = (answers: Data) => planMarks(form, createFullAnswers(answers)).map((mark) => String(mark.target)).filter((pdfName) => pdfName.startsWith('strike_')).sort(compareText);
const getPersonLine = (answers: Data) => planMarks(form, createFullAnswers(answers)).find((mark) => mark.target === 'person_name')?.text;
const getPapers = (answers: Data) => form.attachments(createFullAnswers(answers)).join('\n');

test('nothing is crossed out until the user answers', () => {
  assert.deepEqual(getStruckWords({}), []);
  assert.equal(getPersonLine({}), undefined);
});

test('every word that does not apply is crossed out, never the one that does', () => {
  assert.deepEqual(getStruckWords({ relation: 'daughter' }), ['strike_husband', 'strike_son', 'strike_wife']);
  assert.deepEqual(getStruckWords({ validity: 'permanent' }), ['strike_reviewable']);
  assert.deepEqual(getStruckWords({ validity: 'reviewable' }), ['strike_permanent']);
  for (const relation of ['self', 'other']) assert.equal(getStruckWords({ relation }).length, 4);
});

test('the line for the person says who it is', () => {
  assert.equal(getPersonLine({ relation: 'self' }), 'MINE');
  assert.equal(getPersonLine({ relation: 'daughter', otherRelation: 'mama' }), 'MARIA POPESCU');
  assert.equal(getPersonLine({ relation: 'other', otherRelation: 'mama' }), 'MAMA, MARIA POPESCU');
});

test('the papers follow from who owns the car', () => {
  assert.doesNotMatch(getPapers({ relation: 'self', car: 'person', carSameAddress: 'no' }), /căsătorie|naștere|comodat|proprietarului|reprezentant/);
  assert.match(getPapers({ relation: 'wife', car: 'spouse', carSameAddress: 'yes' }), /căsătorie/);
  assert.doesNotMatch(getPapers({ relation: 'wife', car: 'spouse', carSameAddress: 'yes' }), /comodat/);
  assert.match(getPapers({ relation: 'son', car: 'family', carSameAddress: 'no' }), /comodat/);
  assert.match(getPapers({ relation: 'son' }), /căsătorie[\s\S]*comodat/);
});

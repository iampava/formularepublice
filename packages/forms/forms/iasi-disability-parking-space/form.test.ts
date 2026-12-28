import assert from 'node:assert/strict';
import { test } from 'vitest';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import { compareText } from '@formulare/engine/sorting';
import { requireValue } from '@formulare/engine/required';
import { loadForm } from '../../load-form';

const { form } = requireValue(await loadForm('iasi-disability-parking-space'), 'the form iasi-disability-parking-space');

const createData = (answers: Data): Data => ({ ...form.defaults(), personName: 'Maria Popescu', ...answers });
const getStruckWords = (answers: Data) => planMarks(form, createData(answers)).map((m) => String(m.target)).filter((t) => t.startsWith('strike_')).sort(compareText);
const getPersonLine = (answers: Data) => planMarks(form, createData(answers)).find((m) => m.target === 'person_name')?.text;
const getPapers = (answers: Data) => form.attachments(createData(answers)).join('\n');

test('nothing is crossed out until the user answers', () => {
  assert.deepEqual(getStruckWords({}), []);
  assert.equal(getPersonLine({}), undefined);
});

test('every word that does not apply is crossed out, never the one that does', () => {
  assert.deepEqual(getStruckWords({ relation: 'daughter' }), ['strike_husband', 'strike_son', 'strike_wife']);
  // The validity is only asked once the relation is known; for the person themself, the four relations are struck too.
  const relationStrikes = ['strike_daughter', 'strike_husband', 'strike_son', 'strike_wife'];
  assert.deepEqual(getStruckWords({ relation: 'self', validity: 'permanent' }), [...relationStrikes, 'strike_reviewable'].sort(compareText));
  assert.deepEqual(getStruckWords({ relation: 'self', validity: 'reviewable' }), [...relationStrikes, 'strike_permanent'].sort(compareText));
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

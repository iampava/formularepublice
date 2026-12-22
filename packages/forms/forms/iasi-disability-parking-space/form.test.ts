import assert from 'node:assert/strict';
import { test } from 'vitest';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form from './form';

const data = (answers: Data): Data => ({ ...form.defaults(), personName: 'Maria Popescu', ...answers });
const struck = (answers: Data) => planMarks(form, data(answers)).map((m) => String(m.target)).filter((t) => t.startsWith('strike_')).sort();
const personLine = (answers: Data) => planMarks(form, data(answers)).find((m) => m.target === 'person_name')?.text;
const papers = (answers: Data) => form.attachments(data(answers)).join('\n');

test('nothing is crossed out until the user answers', () => {
  assert.deepEqual(struck({}), []);
  assert.equal(personLine({}), undefined);
});

test('every word that does not apply is crossed out, never the one that does', () => {
  assert.deepEqual(struck({ relation: 'daughter' }), ['strike_husband', 'strike_son', 'strike_wife']);
  assert.deepEqual(struck({ validity: 'permanent' }), ['strike_reviewable']);
  assert.deepEqual(struck({ validity: 'reviewable' }), ['strike_permanent']);
  for (const relation of ['self', 'other']) assert.equal(struck({ relation }).length, 4);
});

test('the line for the person says who it is', () => {
  assert.equal(personLine({ relation: 'self' }), 'MINE');
  assert.equal(personLine({ relation: 'daughter', otherRelation: 'mama' }), 'MARIA POPESCU');
  assert.equal(personLine({ relation: 'other', otherRelation: 'mama' }), 'MAMA, MARIA POPESCU');
});

test('the papers follow from who owns the car', () => {
  assert.doesNotMatch(papers({ relation: 'self', car: 'person', carSameAddress: 'no' }), /căsătorie|naștere|comodat|proprietarului|reprezentant/);
  assert.match(papers({ relation: 'wife', car: 'spouse', carSameAddress: 'yes' }), /căsătorie/);
  assert.doesNotMatch(papers({ relation: 'wife', car: 'spouse', carSameAddress: 'yes' }), /comodat/);
  assert.match(papers({ relation: 'son', car: 'family', carSameAddress: 'no' }), /comodat/);
  assert.match(papers({ relation: 'son' }), /căsătorie[^]*comodat/);
});

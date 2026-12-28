import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getFlag, getLabelledAnswer, getList, getText } from '../src/answers';
import type { Data } from '../src/types';

const savedAnswers: Data = { name: 'Ana', papers: ['id', 'deed'], isOwner: true, unanswered: null };

test('each reader gives the answer when it has the type the reader expects', () => {
  assert.equal(getText(savedAnswers, 'name'), 'Ana');
  assert.deepEqual(getList(savedAnswers, 'papers'), ['id', 'deed']);
  assert.equal(getFlag(savedAnswers, 'isOwner'), true);
});

test('a missing answer reads as nothing', () => {
  assert.equal(getText(savedAnswers, 'unanswered'), null);
  assert.deepEqual(getList(savedAnswers, 'missing'), []);
  assert.equal(getFlag(savedAnswers, 'missing'), false);
});

test('an answer of another type reads as nothing', () => {
  assert.equal(getText(savedAnswers, 'papers'), null);
  assert.equal(getText(savedAnswers, 'isOwner'), null);
  assert.deepEqual(getList(savedAnswers, 'name'), []);
  assert.equal(getFlag(savedAnswers, 'name'), false);
});

test('a labelled answer puts the label before the text, and is nothing when the text is missing or empty', () => {
  assert.equal(getLabelledAnswer({ number: '12' }, 'number', 'nr.'), 'nr. 12');
  assert.equal(getLabelledAnswer({ number: '' }, 'number', 'nr.'), null);
  assert.equal(getLabelledAnswer({}, 'number', 'nr.'), null);
  assert.equal(getLabelledAnswer({ number: ['12'] }, 'number', 'nr.'), null);
});

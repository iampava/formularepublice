import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getFlag, getList, getText } from '../src/answers';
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

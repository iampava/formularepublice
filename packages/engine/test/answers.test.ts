import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getText } from '../src/answers';
import type { Data } from '../src/types';

const savedAnswers: Data = { name: 'Ana', papers: ['id', 'deed'], isOwner: true, unanswered: null };

test('the reader gives the answer when it is text', () => {
  assert.equal(getText(savedAnswers, 'name'), 'Ana');
});

test('a missing answer reads as nothing', () => {
  assert.equal(getText(savedAnswers, 'unanswered'), null);
});

test('an answer of another type reads as nothing', () => {
  assert.equal(getText(savedAnswers, 'papers'), null);
  assert.equal(getText(savedAnswers, 'isOwner'), null);
});

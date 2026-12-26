import assert from 'node:assert/strict';
import { test } from 'vitest';
import { keepFittingAnswers } from '../src/model';
import type { Form } from '../src/types';

const form: Form = {
  prepare: [], fileName: () => '', defaults: () => ({}), attachments: () => [], after: () => [],
  steps: [{ group: '', title: '', sections: [{ fields: [
    { key: 'name', label: 'Name' },
    { key: 'papers', label: 'Papers', type: 'multi', options: [] },
    { key: 'isOwner', label: 'Owner', type: 'check' },
  ] }] }],
};

test('answers that fit their question are kept, also those to unknown questions', () => {
  const answers = { name: 'Ana', papers: ['id'], isOwner: true, removedQuestion: 'x' };
  assert.deepEqual(keepFittingAnswers(form, answers), answers);
});

test('answers saved before a question changed its type are dropped', () => {
  assert.deepEqual(keepFittingAnswers(form, { name: ['Ana'], papers: 'id', isOwner: 'yes' }), {});
});

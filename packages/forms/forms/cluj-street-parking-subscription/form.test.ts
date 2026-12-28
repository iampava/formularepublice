import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import { requireValue } from '@formulare/engine/required';
import { loadForm } from '../../load-form';

const { form } = requireValue(await loadForm('cluj-street-parking-subscription'), 'the form cluj-street-parking-subscription');

const getTicks = (data: Data) => planMarks(form, data).filter((mark) => mark.tick).map((mark) => mark.target);

describe('cluj-street-parking-subscription', () => {
  test('nothing is ticked until the user answers', () => {
    assert.deepEqual(getTicks(form.defaults()), []);
  });

  test('each e-mail declaration is ticked only if the user ticked it', () => {
    assert.deepEqual(getTicks({ reply: 'email' }), ['email_reply']);
    assert.deepEqual(getTicks({ reply: 'email', emailTerms: ['consent'] }), ['email_reply', 'email_consent']);
  });

  test('without a reply by e-mail, no address or declaration is written', () => {
    assert.deepEqual(planMarks(form, { reply: 'no', email: 'ana@example.com', emailTerms: ['changes', 'consent', 'liability'] }), []);
  });
});

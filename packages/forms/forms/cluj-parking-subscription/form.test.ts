import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import street from '../cluj-street-parking-subscription/form';
import garage from './form';

for (const [formName, form] of Object.entries({ garage, street })) describe(formName, () => {
  const getTicks = (answers: Data) => planMarks(form, answers).filter((mark) => mark.tick).map((mark) => mark.target);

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

test('naming the car park ticks its box', () => {
  assert.deepEqual(planMarks(garage, { garage: 'Negoiu F.N.' }), [{ target: 'garage', text: 'NEGOIU F.N.' }, { target: 'garage_box', tick: true }]);
});

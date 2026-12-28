import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { planMarks } from '@formulare/engine/pdf';
import { requireValue } from '@formulare/engine/required';
import type { Data } from '@formulare/engine/types';
import { loadForm } from '../../load-form';

const { form } = requireValue(await loadForm('cluj-parking-subscription'), 'the form cluj-parking-subscription');
const getTicks = (data: Data) => planMarks(form, data).filter((mark) => mark.tick).map((mark) => mark.target);

describe('cluj-parking-subscription', () => {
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

  test('naming the car park ticks its box', () => {
    assert.deepEqual(planMarks(form, { garage: 'Negoiu F.N.' }), [{ target: 'garage', text: 'NEGOIU F.N.' }, { target: 'garage_box', tick: true }]);
  });

  test('the date of signing starts as today and is written on a plain line', () => {
    const today = requireValue(form.defaults().signingDate, 'the default date of signing');
    const [year, month, day] = String(today).split('-');
    assert.deepEqual(planMarks(form, { signingDate: today }), [{ target: 'signing_date', text: `${day}.${month}.${year}` }]);
  });

  test('the file is named after the applicant', () => {
    assert.equal(form.fileName({ name: 'Ana Pop' }), 'abonament-parking-Ana Pop');
    assert.equal(form.fileName({}), 'abonament-parking-cerere');
  });
});

// The shared questions are tested in ../bucharest-s5-building-tax/form.test.ts.
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form from './form';
import { compareText } from '@formulare/engine/sorting';

const getEmailMarks = (data: Data) => planMarks(form, data).map((mark) => String(mark.target)).filter((target) => target.startsWith('email_')).sort(compareText);

test('the four e-mail statements are ticked only by a "yes"', () => {
  assert.deepEqual(getEmailMarks({ owner1_email: 'ana@example.com' }), []);
  assert.deepEqual(getEmailMarks({ owner1_email: 'ana@example.com', emailReply: 'no' }), []);
  const yes = { owner1_email: 'Ana@example.com', emailReply: 'yes' };
  assert.deepEqual(getEmailMarks(yes), ['email_changes', 'email_consent', 'email_liability', 'email_reply', 'email_reply_address']);
  assert.equal(planMarks(form, yes).find((mark) => mark.target === 'email_reply_address')?.text, 'Ana@example.com');
});

test('a sketch is asked only for houses', () => {
  const hasSketch = (kind: string) => form.attachments({ kind, origin: 'bought' }).some((attachment) => attachment.startsWith('Schița'));
  assert.deepEqual([hasSketch('house'), hasSketch('flat')], [true, false]);
});

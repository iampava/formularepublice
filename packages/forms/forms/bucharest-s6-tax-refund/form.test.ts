import assert from 'node:assert/strict';
import { test } from 'vitest';
import { stepErrors } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form from './form';

const typical: Data = {
  ...form.defaults(), amount: '250', tax: 'Impozit pe clădire 2026', reason: 'twice', paidBy: 'receipt', paymentNumber: '55', paymentDate: '2026-02-10',
  name: 'Ana Popescu', cnp: '2900101221142', idNumber: '123456', quality: 'owner', home_county: 'București', home_sector: '6', home_street: 'Strada Florilor', home_number: '10',
  payBy: 'bank', iban: 'RO49AAAA1B31007593840000', bank: 'BCR', papers: ['identity', 'payment', 'mandate'], signingDate: '2026-03-15',
};
const textAt = (data: Data, target: string) => planMarks(form, data).find((m) => m.target === target)?.text;
const ticks = (data: Data) => planMarks(form, data).filter((m) => m.tick).map((m) => m.target);
const underlines = (data: Data) => planMarks(form, data).filter((m) => m.text?.startsWith('—') && !String(m.target).endsWith('_strike')).map((m) => m.target).sort();

test('nothing is chosen until the user answers, apart from the usual identity card', () => {
  assert.deepEqual(ticks(form.defaults()), []);
  assert.deepEqual(underlines(form.defaults()), ['id_ci']);
});

test('a typical request is complete', () => {
  assert.deepEqual(form.steps.flatMap((s) => stepErrors(s, typical)), []);
  assert.deepEqual(ticks(typical), ['pay_bank']);
  assert.deepEqual(underlines(typical), ['id_ci', 'paid_receipt', 'quality_owner']);
  assert.equal(textAt(typical, 'reason'), 'AM PLĂTIT DE DOUĂ ORI ACEEAȘI SUMĂ');
  assert.equal(textAt(typical, 'payment_document'), 'NR. 55 DIN 10.02.2026');
});

test('a card payment is written in words, as the paper has no word for it', () => {
  const online = { ...typical, paidBy: 'online' };
  assert.deepEqual(underlines(online), ['id_ci', 'quality_owner']);
  assert.equal(textAt(online, 'payment_document'), 'PLATĂ ONLINE CU CARDUL NR. 55 DIN 10.02.2026');
});

test('answers for another way of payment stay off the paper', () => {
  const postal = { ...typical, payBy: 'postal', postalAddress: 'Strada Florilor 10' };
  assert.equal(textAt(postal, 'iban'), undefined);
  assert.equal(textAt(typical, 'postal_address'), undefined);
  assert.equal(textAt(postal, 'postal_address'), 'STRADA FLORILOR 10');
});

test('one tap copies the home address', () => {
  const quick = form.steps.flatMap((s) => s.sections.flatMap((x) => x.fields)).find((f) => f.key === 'postalIsHome')!;
  assert.deepEqual(quick.set!(typical), { postalAddress: 'Strada Florilor nr. 10, sector 6, București' });
  assert.deepEqual(quick.set!({ ...typical, home_county: 'Ilfov', home_city: 'Bragadiru', home_sector: '6' }), { postalAddress: 'Strada Florilor nr. 10, Bragadiru, jud. Ilfov' });
});

test('the mandate is a paper only for someone acting for another person', () => {
  assert.equal(form.attachments(typical).length, 2);
  assert.equal(form.attachments({ ...typical, quality: 'proxy' }).length, 3);
});

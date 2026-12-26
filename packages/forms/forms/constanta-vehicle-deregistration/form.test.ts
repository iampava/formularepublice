import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getAllFields, applyAnswer, isVisible, getStepErrors } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form from './form';
import { compareText } from '@formulare/engine/sorting';

const typicalAnswers: Data = {
  reason: 'sold', since: '2026-03-01', documentDate: '2026-03-01', kind: 'motor', make: 'Dacia Logan', acquiredOn: '2015-05-20',
  chassisNumber: 'UU1LSDAAH12345678', engineCapacity: '1461',
  buyer_name: 'Ion Ionescu', buyer_county: 'București', buyer_sector: '3', buyer_street: 'Lungă',
  owner_name: 'Ana Popescu', owner_cnp: '2900101221142', owner_idSeries: 'KZ', owner_idNumber: '123456', capacity: 'owner',
  owner_county: 'Constanța', owner_city: 'Constanța', owner_street: 'Mircea cel Bătrân',
};
const findField = (key: string) => getAllFields(form).find((field) => field.key === key)!;
const getTextAt = (answers: Data, target: string) => planMarks(form, answers).find((mark) => mark.target === target)?.text;
const getUnderlined = (answers: Data) => planMarks(form, answers).map((mark) => String(mark.target)).filter((pdfName) => pdfName.startsWith('underline_')).sort(compareText);

test('nothing is written until the user answers', () => {
  assert.deepEqual(planMarks(form, form.defaults()), []);
});

test('a typical sale has nothing missing', () => {
  assert.deepEqual(form.steps.flatMap((step) => getStepErrors(step, typicalAnswers)).map((error) => error.field.key), []);
});

test('the chosen printed words are underlined, and only those', () => {
  assert.deepEqual(getUnderlined(typicalAnswers), ['underline_owner', 'underline_sold']);
  const underlinedWordByReason = { scrapped: 'scrapped', stolen: 'stolen', exported: 'exported', leasingEnded: 'leasing_ended', moved: 'moved' };
  for (const [reason, word] of Object.entries(underlinedWordByReason)) assert.deepEqual(getUnderlined({ ...typicalAnswers, reason, capacity: 'heir' }), ['underline_heir', `underline_${word}`].sort(compareText));
});

test('the new owner is only for vehicles that changed hands', () => {
  assert.equal(getTextAt(typicalAnswers, 'buyer_county_or_sector'), 'SECTOR 3');
  assert.equal(getTextAt(typicalAnswers, 'buyer_city'), 'BUCUREȘTI');
  const scrappedAnswers = { ...typicalAnswers, reason: 'scrapped' };
  for (const pdfName of ['buyer_name', 'buyer_city', 'buyer_county_or_sector', 'buyer_street']) assert.equal(getTextAt(scrappedAnswers, pdfName), undefined, pdfName);
  assert.equal(getTextAt({ ...typicalAnswers, buyer_county: 'Tulcea', buyer_city: 'Măcin' }, 'buyer_county_or_sector'), 'TULCEA');
});

test('a sale suggests its date for the contract', () => {
  assert.equal(applyAnswer(findField('since'), '2026-04-02', { reason: 'sold' }).documentDate, '2026-04-02');
  assert.equal(applyAnswer(findField('since'), '2026-04-02', { reason: 'scrapped' }).documentDate, undefined);
});

test('engine and load are asked for the vehicles that have them', () => {
  const trailerAnswers = { ...typicalAnswers, kind: 'trailer', loadCapacity: '0,75' };
  assert.equal(getTextAt(trailerAnswers, 'engine_capacity'), undefined);
  assert.equal(getTextAt(trailerAnswers, 'load_capacity'), '0,75');
  assert.equal(getTextAt({ ...trailerAnswers, kind: 'motor' }, 'load_capacity'), undefined);
});

test('the second block is only for a proxy', () => {
  const proxyAnswers = { ...typicalAnswers, proxy_name: 'Dan Marin', proxy_county: 'București', proxy_sector: '2' };
  assert.ok(!planMarks(form, proxyAnswers).some((mark) => String(mark.target).startsWith('proxy_')));
  const representedAnswers = { ...proxyAnswers, represented: true };
  assert.equal(getTextAt(representedAnswers, 'proxy_name'), 'DAN MARIN');
  assert.equal(getTextAt(representedAnswers, 'proxy_city'), 'BUCUREȘTI');
  assert.equal(getTextAt(representedAnswers, 'proxy_village_or_sector'), 'SECTOR 2');
  assert.deepEqual(getUnderlined(representedAnswers), ['underline_proxy', 'underline_sold']);
  assert.equal(isVisible(findField('capacity'), representedAnswers), false);
});

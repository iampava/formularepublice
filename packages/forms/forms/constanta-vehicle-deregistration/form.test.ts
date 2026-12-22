import assert from 'node:assert/strict';
import { test } from 'vitest';
import { allFields, answer, isVisible, stepErrors } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form from './form';

const typical: Data = {
  reason: 'sold', since: '2026-03-01', documentDate: '2026-03-01', kind: 'motor', make: 'Dacia Logan', acquiredOn: '2015-05-20',
  chassisNumber: 'UU1LSDAAH12345678', engineCapacity: '1461',
  buyer_name: 'Ion Ionescu', buyer_county: 'București', buyer_sector: '3', buyer_street: 'Lungă',
  owner_name: 'Ana Popescu', owner_cnp: '2900101221142', owner_idSeries: 'KZ', owner_idNumber: '123456', capacity: 'owner',
  owner_county: 'Constanța', owner_city: 'Constanța', owner_street: 'Mircea cel Bătrân',
};
const field = (key: string) => allFields(form).find((f) => f.key === key)!;
const textAt = (data: Data, target: string) => planMarks(form, data).find((m) => m.target === target)?.text;
const underlined = (data: Data) => planMarks(form, data).map((m) => String(m.target)).filter((t) => t.startsWith('underline_')).sort();

test('nothing is written until the user answers', () => {
  assert.deepEqual(planMarks(form, form.defaults()), []);
});

test('a typical sale has nothing missing', () => {
  assert.deepEqual(form.steps.flatMap((s) => stepErrors(s, typical)).map((e) => e.field.key), []);
});

test('the chosen printed words are underlined, and only those', () => {
  assert.deepEqual(underlined(typical), ['underline_owner', 'underline_sold']);
  const words = { scrapped: 'scrapped', stolen: 'stolen', exported: 'exported', leasingEnded: 'leasing_ended', moved: 'moved' };
  for (const [reason, word] of Object.entries(words)) assert.deepEqual(underlined({ ...typical, reason, capacity: 'heir' }), ['underline_heir', `underline_${word}`].sort());
});

test('the new owner is only for vehicles that changed hands', () => {
  assert.equal(textAt(typical, 'buyer_county_or_sector'), 'SECTOR 3');
  assert.equal(textAt(typical, 'buyer_city'), 'BUCUREȘTI');
  const scrapped = { ...typical, reason: 'scrapped' };
  for (const place of ['buyer_name', 'buyer_city', 'buyer_county_or_sector', 'buyer_street']) assert.equal(textAt(scrapped, place), undefined, place);
  assert.equal(textAt({ ...typical, buyer_county: 'Tulcea', buyer_city: 'Măcin' }, 'buyer_county_or_sector'), 'TULCEA');
});

test('a sale suggests its date for the contract', () => {
  assert.equal(answer(field('since'), '2026-04-02', { reason: 'sold' }).documentDate, '2026-04-02');
  assert.equal(answer(field('since'), '2026-04-02', { reason: 'scrapped' }).documentDate, undefined);
});

test('engine and load are asked for the vehicles that have them', () => {
  const trailer = { ...typical, kind: 'trailer', loadCapacity: '0,75' };
  assert.equal(textAt(trailer, 'engine_capacity'), undefined);
  assert.equal(textAt(trailer, 'load_capacity'), '0,75');
  assert.equal(textAt({ ...trailer, kind: 'motor' }, 'load_capacity'), undefined);
});

test('the second block is only for a proxy', () => {
  const data = { ...typical, proxy_name: 'Dan Marin', proxy_county: 'București', proxy_sector: '2' };
  assert.ok(!planMarks(form, data).some((m) => String(m.target).startsWith('proxy_')));
  const represented = { ...data, represented: true };
  assert.equal(textAt(represented, 'proxy_name'), 'DAN MARIN');
  assert.equal(textAt(represented, 'proxy_city'), 'BUCUREȘTI');
  assert.equal(textAt(represented, 'proxy_village_or_sector'), 'SECTOR 2');
  assert.deepEqual(underlined(represented), ['underline_proxy', 'underline_sold']);
  assert.equal(isVisible(field('capacity'), represented), false);
});

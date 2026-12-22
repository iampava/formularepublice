import assert from 'node:assert/strict';
import { test } from 'vitest';
import { allFields, isVisible } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form, { fillLines } from './form';

const typical: Data = {
  ...form.defaults(), name: 'Ana Popescu', cnp: '2900101221144', idSeries: 'MZ', idNumber: '123456', home_city: 'Iași', home_street: 'Strada Florilor', home_number: '10',
  purpose: 'transfer', assets: ['realEstate'], property1: 'Strada Florilor nr. 10, Iași', quality: 'owner', signingDate: '2026-03-05',
};
const textAt = (data: Data, target: string) => planMarks(form, data).find((m) => m.target === target)?.text;
const ticks = (data: Data) => planMarks(form, data).filter((m) => m.tick).map((m) => m.target).sort();
const underlines = (data: Data) => planMarks(form, data).filter((m) => m.text?.startsWith('—')).map((m) => m.target);
const visible = (key: string, data: Data) => isVisible(allFields(form).find((f) => f.key === key)!, data);

test('nothing is ticked until the user answers', () => {
  assert.deepEqual(ticks(form.defaults()), []);
});

test('the goods go under the purpose that was chosen', () => {
  assert.deepEqual(ticks(typical), ['transfer_real_estate']);
  assert.equal(textAt(typical, 'transfer_real_estate_line1'), 'STRADA FLORILOR NR. 10, IAȘI');
  const asset = { ...typical, purpose: 'asset', assets: ['realEstate', 'vehicles'], vehicleAddress: 'Iași' };
  assert.deepEqual(ticks(asset), ['asset_real_estate', 'asset_vehicles']);
  assert.equal(textAt(asset, 'transfer_real_estate_line1'), undefined);
  assert.equal(textAt(asset, 'asset_vehicles_line1'), 'IAȘI');
});

test('goods stay off the paper when the purpose has nothing to do with them', () => {
  const other = { ...typical, purpose: 'other', otherPurpose: 'Dosar' };
  assert.deepEqual(ticks(other), []);
  assert.equal(textAt(other, 'other_purpose_line1'), 'DOSAR');
  assert.equal(textAt(typical, 'other_purpose_line1'), undefined);
});

test('only the words that apply are underlined', () => {
  assert.deepEqual(underlines(typical), ['id_ci', 'quality_owner']);
  assert.deepEqual(underlines({ ...typical, idType: 'passport', quality: 'heir' }), ['id_passport', 'quality_heir']);
});

test('a single owner is not asked about shares', () => {
  assert.equal(visible('share', typical), false);
  assert.deepEqual(ticks({ ...typical, share: 'own' }), ['transfer_real_estate']);
  assert.deepEqual(ticks({ ...typical, quality: 'coOwner', share: 'own' }), ['share_only', 'transfer_real_estate']);
  assert.deepEqual(ticks({ ...typical, quality: 'heir', share: 'single' }), ['transfer_real_estate']);
});

test('the document matches the capacity in which the request is made', () => {
  const data = { ...typical, ownershipDocument: 'Contract 1', mandateDocument: 'Procură 2' };
  assert.equal(textAt(data, 'proof_document'), 'CONTRACT 1');
  assert.equal(textAt({ ...data, quality: 'proxy' }, 'proof_document'), 'PROCURĂ 2');
  assert.equal(visible('mandateDocument', data), false);
});

test('one tap copies the home address, with the sector in Bucharest', () => {
  const quick = allFields(form).find((f) => f.key === 'propertyIsHome')!;
  const data = { ...typical, home_city: 'București', home_sector: '3', home_apartment: '4' };
  assert.deepEqual(quick.set!(data), { property1: 'Strada Florilor nr. 10, ap. 4, București, sector 3' });
  assert.equal(textAt(data, 'city'), 'BUCUREȘTI, SECTOR 3');
});

test('long texts continue on the next line and never lose words', () => {
  assert.deepEqual(fillLines('aaa bbb ccc', [3, 7]), ['aaa', 'bbb ccc']);
  const long = 'cuvânt '.repeat(60).trim();
  assert.equal(fillLines(long, [20, 40, 30]).join(' '), long);
  assert.deepEqual(fillLines('', [3, 7]), ['', '']);
});

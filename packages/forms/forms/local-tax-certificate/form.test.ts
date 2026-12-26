import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getAllFields, isVisible } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form, { fillLines } from './form';
import { compareText } from '@formulare/engine/sorting';

const typical: Data = {
  ...form.defaults(), name: 'Ana Popescu', cnp: '2900101221144', idSeries: 'MZ', idNumber: '123456', home_city: 'Iași', home_street: 'Strada Florilor', home_number: '10',
  purpose: 'transfer', assets: ['realEstate'], property1: 'Strada Florilor nr. 10, Iași', quality: 'owner', signingDate: '2026-03-05',
};
const getTextAt = (data: Data, target: string) => planMarks(form, data).find((mark) => mark.target === target)?.text;
const getTicks = (data: Data) => planMarks(form, data).filter((mark) => mark.tick).map((mark) => String(mark.target)).sort(compareText);
const getUnderlines = (data: Data) => planMarks(form, data).filter((mark) => mark.text?.startsWith('—')).map((mark) => mark.target);
const isFieldVisible = (key: string, data: Data) => isVisible(getAllFields(form).find((field) => field.key === key)!, data);

test('nothing is ticked until the user answers', () => {
  assert.deepEqual(getTicks(form.defaults()), []);
});

test('the goods go under the purpose that was chosen', () => {
  assert.deepEqual(getTicks(typical), ['transfer_real_estate']);
  assert.equal(getTextAt(typical, 'transfer_real_estate_line1'), 'STRADA FLORILOR NR. 10, IAȘI');
  const asset = { ...typical, purpose: 'asset', assets: ['realEstate', 'vehicles'], vehicleAddress: 'Iași' };
  assert.deepEqual(getTicks(asset), ['asset_real_estate', 'asset_vehicles']);
  assert.equal(getTextAt(asset, 'transfer_real_estate_line1'), undefined);
  assert.equal(getTextAt(asset, 'asset_vehicles_line1'), 'IAȘI');
});

test('goods stay off the paper when the purpose has nothing to do with them', () => {
  const other = { ...typical, purpose: 'other', otherPurpose: 'Dosar' };
  assert.deepEqual(getTicks(other), []);
  assert.equal(getTextAt(other, 'other_purpose_line1'), 'DOSAR');
  assert.equal(getTextAt(typical, 'other_purpose_line1'), undefined);
});

test('only the words that apply are underlined', () => {
  assert.deepEqual(getUnderlines(typical), ['id_ci', 'quality_owner']);
  assert.deepEqual(getUnderlines({ ...typical, idType: 'passport', quality: 'heir' }), ['id_passport', 'quality_heir']);
});

test('a single owner is not asked about shares', () => {
  assert.equal(isFieldVisible('share', typical), false);
  assert.deepEqual(getTicks({ ...typical, share: 'own' }), ['transfer_real_estate']);
  assert.deepEqual(getTicks({ ...typical, quality: 'coOwner', share: 'own' }), ['share_only', 'transfer_real_estate']);
  assert.deepEqual(getTicks({ ...typical, quality: 'heir', share: 'single' }), ['transfer_real_estate']);
});

test('the document matches the capacity in which the request is made', () => {
  const data = { ...typical, ownershipDocument: 'Contract 1', mandateDocument: 'Procură 2' };
  assert.equal(getTextAt(data, 'proof_document'), 'CONTRACT 1');
  assert.equal(getTextAt({ ...data, quality: 'proxy' }, 'proof_document'), 'PROCURĂ 2');
  assert.equal(isFieldVisible('mandateDocument', data), false);
});

test('one tap copies the home address, with the sector in Bucharest', () => {
  const quick = getAllFields(form).find((field) => field.key === 'propertyIsHome')!;
  const data = { ...typical, home_city: 'București', home_sector: '3', home_apartment: '4' };
  assert.deepEqual(quick.set!(data), { property1: 'Strada Florilor nr. 10, ap. 4, București, sector 3' });
  assert.equal(getTextAt(data, 'city'), 'BUCUREȘTI, SECTOR 3');
});

test('long texts continue on the next line and never lose words', () => {
  assert.deepEqual(fillLines('aaa bbb ccc', [3, 7]), ['aaa', 'bbb ccc']);
  const long = 'cuvânt '.repeat(60).trim();
  assert.equal(fillLines(long, [20, 40, 30]).join(' '), long);
  assert.deepEqual(fillLines('', [3, 7]), ['', '']);
});

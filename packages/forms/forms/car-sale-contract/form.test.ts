import assert from 'node:assert/strict';
import { test } from 'vitest';
import { isVisible } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import { getFieldByKey } from '../../test/fields';
import { requireValue } from '@formulare/engine/required';
import { loadForm } from '../../load-form';

const { form } = requireValue(await loadForm('car-sale-contract'), 'the form car-sale-contract');

const typical: Data = {
  ...form.defaults(),
  seller_personName: 'Ana Popescu', seller_cnp: '2900101221144', seller_county: 'Iași', seller_city: 'Iași', seller_street: 'Lăpușneanu', seller_idNumber: '123456',
  buyer_personName: 'Ion Ionescu', buyer_county: 'București', buyer_sector: '3', buyer_street: 'Unirii',
  brand: 'Dacia', capacity: '1461', price: '12500',
};
const getTextAt = (data: Data, target: string) => planMarks(form, data).find((m) => m.target === target)?.text;
const getTicks = (data: Data) => planMarks(form, data).filter((m) => m.tick).map((m) => m.target);
const isFieldVisible = (data: Data, key: string) => isVisible(getFieldByKey(form, key), data);

test('the price is asked once and written twice', () => {
  assert.equal(getTextAt(typical, 'price'), '12.500');
  assert.equal(getTextAt(typical, 'price_words'), 'DOUĂSPREZECE MII CINCI SUTE DE LEI');
});

test('nothing is ticked until the user says whether there are annexes', () => {
  assert.deepEqual(getTicks(form.defaults()), []);
  assert.deepEqual(getTicks(typical), []);
  assert.deepEqual(getTicks({ ...typical, annexes: 'no' }), ['annexes_no']);
  assert.deepEqual(getTicks({ ...typical, annexes: 'yes' }), ['annexes_yes']);
});

test('the fiscal address repeats the home address unless it is another one', () => {
  assert.equal(getTextAt(typical, 'seller_fiscal_street'), 'LĂPUȘNEANU');
  assert.equal(getTextAt(typical, 'buyer_fiscal_city'), 'BUCUREȘTI');
  assert.equal(getTextAt(typical, 'buyer_fiscal_place'), 'SECTOR 3');
  assert.equal(isFieldVisible(typical, 'seller_fiscal_street'), false);
  const other = { ...typical, seller_otherFiscal: true, seller_fiscal_street: 'Copou' };
  assert.equal(getTextAt(other, 'seller_street'), 'LĂPUȘNEANU');
  assert.equal(getTextAt(other, 'seller_fiscal_street'), 'COPOU');
});

test('in Bucharest only the sector is asked; abroad, neither county nor sector', () => {
  assert.equal(isFieldVisible(typical, 'buyer_city'), false);
  assert.equal(isFieldVisible(typical, 'buyer_sector'), true);
  assert.equal(isFieldVisible(typical, 'seller_sector'), false);
  const abroad = { ...typical, buyer_abroad: true, buyer_country: 'Italia', buyer_city: 'Roma' };
  for (const at of ['buyer', 'buyer_fiscal']) {
    assert.equal(getTextAt(abroad, `${at}_country`), 'ITALIA');
    assert.equal(getTextAt(abroad, `${at}_city`), 'ROMA');
    assert.equal(getTextAt(abroad, `${at}_county`), undefined);
    assert.equal(getTextAt(abroad, `${at}_place`), undefined);
  }
});

test('a company gives its own name and code, and who signs for it', () => {
  const rep = { seller_repName: 'Dan Pop', seller_repRole: 'Administrator' };
  assert.equal(getTextAt({ ...typical, ...rep }, 'seller_rep_name'), undefined);
  assert.equal(getTextAt({ ...typical, ...rep }, 'seller_role'), undefined);
  const company = { ...typical, ...rep, seller_kind: 'company', seller_companyName: 'Auto SRL', seller_cui: 'RO123', seller_isHeir: true };
  assert.equal(getTextAt(company, 'seller_name'), 'AUTO SRL');
  assert.equal(getTextAt(company, 'seller_taxId'), 'RO123');
  assert.equal(getTextAt(company, 'seller_idNumber'), undefined);
  assert.equal(getTextAt(company, 'seller_rep_name'), 'DAN POP');
  assert.equal(getTextAt(company, 'seller_role'), 'ADMINISTRATOR');
  assert.equal(getTextAt(company, 'buyer_name'), 'ION IONESCU');
});

test('an heir sells as an heir and brings the proof', () => {
  const heir = { ...typical, seller_isHeir: true };
  assert.equal(getTextAt(heir, 'seller_role'), 'MOȘTENITOR');
  assert.equal(form.attachments(heir).length, 1);
  assert.deepEqual(form.attachments(typical), []);
});

test('a trailer has a mass in tonnes instead of an engine', () => {
  assert.equal(getTextAt({ ...typical, mass: '750' }, 'vehicle_mass'), undefined);
  const trailer = { ...typical, isTrailer: true, mass: '750' };
  assert.equal(getTextAt(trailer, 'vehicle_mass'), '0,75');
  assert.equal(getTextAt(trailer, 'vehicle_capacity'), undefined);
});

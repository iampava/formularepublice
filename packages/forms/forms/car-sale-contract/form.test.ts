import assert from 'node:assert/strict';
import { test } from 'vitest';
import { isVisible } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form from './form';
import { spellNumber, formatPrice, spellPrice } from './price';
import { getFieldByKey } from '../../test/fields';

const typical: Data = {
  ...form.defaults(),
  seller_personName: 'Ana Popescu', seller_cnp: '2900101221144', seller_county: 'Iași', seller_city: 'Iași', seller_street: 'Lăpușneanu', seller_idNumber: '123456',
  buyer_personName: 'Ion Ionescu', buyer_county: 'București', buyer_sector: '3', buyer_street: 'Unirii',
  brand: 'Dacia', capacity: '1461', price: '12500',
};
const getTextAt = (data: Data, target: string) => planMarks(form, data).find((m) => m.target === target)?.text;
const getTicks = (data: Data) => planMarks(form, data).filter((m) => m.tick).map((m) => m.target);
const isFieldVisible = (data: Data, key: string) => isVisible(getFieldByKey(form, key), data);

test('whole numbers in words', () => {
  const expected: [number, string][] = [
    [0, 'zero'], [1, 'unu'], [12, 'doisprezece'], [14, 'paisprezece'], [21, 'douăzeci și unu'], [60, 'șaizeci'], [100, 'o sută'], [202, 'două sute doi'],
    [1000, 'o mie'], [1001, 'o mie unu'], [2002, 'două mii doi'], [12_012, 'douăsprezece mii doisprezece'], [19_000, 'nouăsprezece mii'],
    [20_000, 'douăzeci de mii'], [21_000, 'douăzeci și una de mii'], [22_000, 'douăzeci și două de mii'], [100_000, 'o sută de mii'],
    [101_000, 'o sută una mii'], [112_000, 'o sută douăsprezece mii'], [1_000_000, 'un milion'], [2_300_000, 'două milioane trei sute de mii'],
    [21_000_000, 'douăzeci și unu de milioane'],
  ];
  for (const [n, words] of expected) assert.equal(spellNumber(n), words);
});

test('prices in words and figures', () => {
  const expected: [string, string, string][] = [
    ['1', '1', 'un leu'], ['2', '2', 'doi lei'], ['19', '19', 'nouăsprezece lei'], ['20', '20', 'douăzeci de lei'], ['105', '105', 'o sută cinci lei'],
    ['1000', '1.000', 'o mie de lei'], ['12500', '12.500', 'douăsprezece mii cinci sute de lei'],
    ['27.950 lei', '27.950', 'douăzeci și șapte de mii nouă sute cincizeci de lei'],
    ['1234567,5', '1.234.567,50', 'un milion două sute treizeci și patru de mii cinci sute șaizeci și șapte de lei și cincizeci de bani'],
    ['10,01', '10,01', 'zece lei și un ban'], ['99.99', '99,99', 'nouăzeci și nouă de lei și nouăzeci și nouă de bani'],
  ];
  for (const [typed, figures, words] of expected) {
    assert.equal(formatPrice(typed), figures);
    assert.equal(spellPrice(typed), words);
  }
  for (const typed of ['', undefined, 'mult', '1000000000']) assert.equal(spellPrice(typed), null);
});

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

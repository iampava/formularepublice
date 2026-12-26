import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getAllFields, isVisible } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form from './form';
import { spellNumber, formatPrice, spellPrice } from './price';

const typicalAnswers: Data = {
  ...form.defaults(),
  seller_personName: 'Ana Popescu', seller_cnp: '2900101221144', seller_county: 'Iași', seller_city: 'Iași', seller_street: 'Lăpușneanu', seller_idNumber: '123456',
  buyer_personName: 'Ion Ionescu', buyer_county: 'București', buyer_sector: '3', buyer_street: 'Unirii',
  brand: 'Dacia', capacity: '1461', price: '12500',
};
const getTextAt = (answers: Data, target: string) => planMarks(form, answers).find((mark) => mark.target === target)?.text;
const getTicks = (answers: Data) => planMarks(form, answers).filter((mark) => mark.tick).map((mark) => mark.target);
const isFieldVisible = (answers: Data, key: string) => isVisible(getAllFields(form).find((field) => field.key === key)!, answers);

test('whole numbers in words', () => {
  const expectedWords: [number, string][] = [
    [0, 'zero'], [1, 'unu'], [12, 'doisprezece'], [14, 'paisprezece'], [21, 'douăzeci și unu'], [60, 'șaizeci'], [100, 'o sută'], [202, 'două sute doi'],
    [1000, 'o mie'], [1001, 'o mie unu'], [2002, 'două mii doi'], [12_012, 'douăsprezece mii doisprezece'], [19_000, 'nouăsprezece mii'],
    [20_000, 'douăzeci de mii'], [21_000, 'douăzeci și una de mii'], [22_000, 'douăzeci și două de mii'], [100_000, 'o sută de mii'],
    [101_000, 'o sută una mii'], [112_000, 'o sută douăsprezece mii'], [1_000_000, 'un milion'], [2_300_000, 'două milioane trei sute de mii'],
    [21_000_000, 'douăzeci și unu de milioane'],
  ];
  for (const [wholeNumber, words] of expectedWords) assert.equal(spellNumber(wholeNumber), words);
});

test('prices in words and figures', () => {
  const expectedPrices: [string, string, string][] = [
    ['1', '1', 'un leu'], ['2', '2', 'doi lei'], ['19', '19', 'nouăsprezece lei'], ['20', '20', 'douăzeci de lei'], ['105', '105', 'o sută cinci lei'],
    ['1000', '1.000', 'o mie de lei'], ['12500', '12.500', 'douăsprezece mii cinci sute de lei'],
    ['27.950 lei', '27.950', 'douăzeci și șapte de mii nouă sute cincizeci de lei'],
    ['1234567,5', '1.234.567,50', 'un milion două sute treizeci și patru de mii cinci sute șaizeci și șapte de lei și cincizeci de bani'],
    ['10,01', '10,01', 'zece lei și un ban'], ['99.99', '99,99', 'nouăzeci și nouă de lei și nouăzeci și nouă de bani'],
  ];
  for (const [typedPrice, figures, words] of expectedPrices) {
    assert.equal(formatPrice(typedPrice), figures);
    assert.equal(spellPrice(typedPrice), words);
  }
  for (const typedPrice of ['', undefined, 'mult', '1000000000']) assert.equal(spellPrice(typedPrice), undefined);
});

test('the price is asked once and written twice', () => {
  assert.equal(getTextAt(typicalAnswers, 'price'), '12.500');
  assert.equal(getTextAt(typicalAnswers, 'price_words'), 'DOUĂSPREZECE MII CINCI SUTE DE LEI');
});

test('nothing is ticked until the user says whether there are annexes', () => {
  assert.deepEqual(getTicks(form.defaults()), []);
  assert.deepEqual(getTicks(typicalAnswers), []);
  assert.deepEqual(getTicks({ ...typicalAnswers, annexes: 'no' }), ['annexes_no']);
  assert.deepEqual(getTicks({ ...typicalAnswers, annexes: 'yes' }), ['annexes_yes']);
});

test('the fiscal address repeats the home address unless it is another one', () => {
  assert.equal(getTextAt(typicalAnswers, 'seller_fiscal_street'), 'LĂPUȘNEANU');
  assert.equal(getTextAt(typicalAnswers, 'buyer_fiscal_city'), 'BUCUREȘTI');
  assert.equal(getTextAt(typicalAnswers, 'buyer_fiscal_place'), 'SECTOR 3');
  assert.equal(isFieldVisible(typicalAnswers, 'seller_fiscal_street'), false);
  const otherFiscalAnswers = { ...typicalAnswers, seller_otherFiscal: true, seller_fiscal_street: 'Copou' };
  assert.equal(getTextAt(otherFiscalAnswers, 'seller_street'), 'LĂPUȘNEANU');
  assert.equal(getTextAt(otherFiscalAnswers, 'seller_fiscal_street'), 'COPOU');
});

test('in Bucharest only the sector is asked; abroad, neither county nor sector', () => {
  assert.equal(isFieldVisible(typicalAnswers, 'buyer_city'), false);
  assert.equal(isFieldVisible(typicalAnswers, 'buyer_sector'), true);
  assert.equal(isFieldVisible(typicalAnswers, 'seller_sector'), false);
  const abroadAnswers = { ...typicalAnswers, buyer_abroad: true, buyer_country: 'Italia', buyer_city: 'Roma' };
  for (const addressKey of ['buyer', 'buyer_fiscal']) {
    assert.equal(getTextAt(abroadAnswers, `${addressKey}_country`), 'ITALIA');
    assert.equal(getTextAt(abroadAnswers, `${addressKey}_city`), 'ROMA');
    assert.equal(getTextAt(abroadAnswers, `${addressKey}_county`), undefined);
    assert.equal(getTextAt(abroadAnswers, `${addressKey}_place`), undefined);
  }
});

test('a company gives its own name and code, and who signs for it', () => {
  const representativeAnswers = { seller_repName: 'Dan Pop', seller_repRole: 'Administrator' };
  assert.equal(getTextAt({ ...typicalAnswers, ...representativeAnswers }, 'seller_rep_name'), undefined);
  assert.equal(getTextAt({ ...typicalAnswers, ...representativeAnswers }, 'seller_role'), undefined);
  const companyAnswers = { ...typicalAnswers, ...representativeAnswers, seller_kind: 'company', seller_companyName: 'Auto SRL', seller_cui: 'RO123', seller_isHeir: true };
  assert.equal(getTextAt(companyAnswers, 'seller_name'), 'AUTO SRL');
  assert.equal(getTextAt(companyAnswers, 'seller_taxId'), 'RO123');
  assert.equal(getTextAt(companyAnswers, 'seller_idNumber'), undefined);
  assert.equal(getTextAt(companyAnswers, 'seller_rep_name'), 'DAN POP');
  assert.equal(getTextAt(companyAnswers, 'seller_role'), 'ADMINISTRATOR');
  assert.equal(getTextAt(companyAnswers, 'buyer_name'), 'ION IONESCU');
});

test('an heir sells as an heir and brings the proof', () => {
  const heirAnswers = { ...typicalAnswers, seller_isHeir: true };
  assert.equal(getTextAt(heirAnswers, 'seller_role'), 'MOȘTENITOR');
  assert.equal(form.attachments(heirAnswers).length, 1);
  assert.deepEqual(form.attachments(typicalAnswers), []);
});

test('a trailer has a mass in tonnes instead of an engine', () => {
  assert.equal(getTextAt({ ...typicalAnswers, mass: '750' }, 'vehicle_mass'), undefined);
  const trailerAnswers = { ...typicalAnswers, isTrailer: true, mass: '750' };
  assert.equal(getTextAt(trailerAnswers, 'vehicle_mass'), '0,75');
  assert.equal(getTextAt(trailerAnswers, 'vehicle_capacity'), undefined);
});

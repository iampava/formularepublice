import assert from 'node:assert/strict';
import { test } from 'vitest';
import { spellAmount, writeAmountInFigures } from '../src/amount-words';

test('whole numbers in words', () => {
  const expected: [string, string][] = [
    ['0', 'zero lei'], ['1', 'un leu'], ['12', 'doisprezece lei'], ['14', 'paisprezece lei'], ['21', 'douăzeci și unu de lei'], ['60', 'șaizeci de lei'],
    ['100', 'o sută de lei'], ['202', 'două sute doi lei'], ['1000', 'o mie de lei'], ['1001', 'o mie unu lei'], ['2002', 'două mii doi lei'],
    ['12012', 'douăsprezece mii doisprezece lei'], ['19000', 'nouăsprezece mii de lei'], ['20000', 'douăzeci de mii de lei'],
    ['21000', 'douăzeci și una de mii de lei'], ['22000', 'douăzeci și două de mii de lei'], ['100000', 'o sută de mii de lei'],
    ['101000', 'o sută una mii de lei'], ['112000', 'o sută douăsprezece mii de lei'], ['1000000', 'un milion de lei'],
    ['2300000', 'două milioane trei sute de mii de lei'], ['21000000', 'douăzeci și unu de milioane de lei'],
  ];
  for (const [typed, words] of expected) assert.equal(spellAmount(typed), words);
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
    assert.equal(writeAmountInFigures(typed), figures);
    assert.equal(spellAmount(typed), words);
  }
  for (const typed of ['', undefined, 'mult', '1000000000']) assert.equal(spellAmount(typed), null);
});

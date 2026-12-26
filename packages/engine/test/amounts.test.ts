import assert from 'node:assert/strict';
import { test } from 'vitest';
import { formatAmount, parseAmount } from '../src/amounts';
import { validateAmount } from '../src/validators';

test('amounts are read the way people write them', () => {
  assert.deepEqual(['2500', '2.500', '2 500 lei', '2500,50', '2.500,5', '0'].map(parseAmount), [2500, 2500, 2500, 2500.5, 2500.5, 0]);
  assert.deepEqual(['', 'zero', '2,500', '-5', 'cam 2000', undefined].map(parseAmount), Array(6).fill(undefined));
  assert.equal(formatAmount(2500.5), '2500,50');
});

test('unreadable amounts are reported, not dropped', () => {
  assert.equal(validateAmount('2.500'), '');
  assert.notEqual(validateAmount('2,500'), '');
});

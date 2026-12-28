import assert from 'node:assert/strict';
import { test } from 'vitest';
import { convertToSlug, fillLines } from '../src/text';

test('long texts continue on the next line and never lose words', () => {
  assert.deepEqual(fillLines('aaa bbb ccc', [3, 7]), ['aaa', 'bbb ccc']);
  const longText = 'cuvânt '.repeat(60).trim();
  assert.equal(fillLines(longText, [20, 40, 30]).join(' '), longText);
  assert.deepEqual(fillLines('', [3, 7]), ['', '']);
});

test('slugs are plain letters, digits and dashes', () => {
  assert.equal(convertToSlug('Taxe locale (primărie)'), 'taxe-locale-primarie');
  assert.equal(convertToSlug('Iași'), 'iasi');
});

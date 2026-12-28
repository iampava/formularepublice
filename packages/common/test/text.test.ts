import assert from 'node:assert/strict';
import { test } from 'vitest';
import { removeDiacritics } from '../src/text.ts';

test('accents come off, so names compare and fit in plain-letter slugs', () => {
  assert.equal(removeDiacritics('Încălzire Iași Țară Ștefan'), 'Incalzire Iasi Tara Stefan');
  assert.equal(removeDiacritics('Bucureşti, with a cedilla'), 'Bucuresti, with a cedilla');
});

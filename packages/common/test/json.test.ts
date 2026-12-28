import assert from 'node:assert/strict';
import { test } from 'vitest';
import { parseJson } from '../src/json.ts';

test('JSON text comes back parsed', () => {
  assert.deepEqual(parseJson('{"formName":"Cerere","tags":[1,2]}'), { formName: 'Cerere', tags: [1, 2] });
  assert.equal(parseJson('"text"'), 'text');
});

test('text that is not JSON gives null instead of throwing', () => {
  for (const brokenText of ['', '{', 'undefined', "{'single':'quotes'}"]) assert.equal(parseJson(brokenText), null, brokenText);
});

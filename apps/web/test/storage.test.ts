import assert from 'node:assert/strict';
import { afterEach, beforeEach, test, vi } from 'vitest';
import { loadProgress, saveProgress } from '../src/lib/storage';

const savedItems = new Map<string, string>();
beforeEach(() => vi.stubGlobal('sessionStorage', {
  getItem: (key: string) => savedItems.get(key) ?? null,
  setItem: (key: string, text: string) => savedItems.set(key, text),
}));
afterEach(() => { savedItems.clear(); vi.unstubAllGlobals(); });

test('saved progress comes back unchanged', () => {
  saveProgress('land-tax', { data: { name: 'Ana', papers: ['id'], isOwner: false }, step: 2, visited: [0, 1] });
  assert.deepEqual(loadProgress('land-tax'), { data: { name: 'Ana', papers: ['id'], isOwner: false }, step: 2, visited: [0, 1] });
});

test('nothing saved, broken JSON and an unknown shape all mean a fresh start', () => {
  assert.equal(loadProgress('land-tax'), null);
  for (const text of ['{', 'null', '{"data":{}}', '{"data":{"name":5},"step":0,"visited":[]}', '{"data":{},"step":-1,"visited":[]}']) {
    savedItems.set('form:land-tax', text);
    assert.equal(loadProgress('land-tax'), null, text);
  }
});

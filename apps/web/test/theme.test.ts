import assert from 'node:assert/strict';
import { afterEach, beforeEach, test, vi } from 'vitest';
import { loadTheme, saveTheme } from '../src/lib/theme';

const savedItems = new Map<string, string>();
beforeEach(() => vi.stubGlobal('localStorage', {
  getItem: (key: string) => savedItems.get(key) ?? null,
  setItem: (key: string, text: string) => savedItems.set(key, text),
  removeItem: (key: string) => savedItems.delete(key),
}));
afterEach(() => { savedItems.clear(); vi.unstubAllGlobals(); });

test('the system decides until the visitor chooses, and again once they choose it back', () => {
  assert.equal(loadTheme(), 'system');
  saveTheme('dark');
  assert.equal(loadTheme(), 'dark');
  saveTheme('system');
  assert.equal(loadTheme(), 'system');
  assert.equal(savedItems.size, 0);
});

test('an unknown saved theme and blocked storage both mean the system decides', () => {
  savedItems.set('theme', 'sepia');
  assert.equal(loadTheme(), 'system');
  vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
  assert.equal(loadTheme(), 'system');
});

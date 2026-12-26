// Loads every form the way the site does, through the catalog and loadForm.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { describe, test } from 'vitest';
import { compareText } from '@formulare/engine/sorting';
import { catalog, loadForm } from '../index';

const formFolderNames = readdirSync(new URL('../forms/', import.meta.url), { withFileTypes: true })
  .filter((directoryEntry) => directoryEntry.isDirectory())
  .map((directoryEntry) => directoryEntry.name);

describe('catalog', () => {
  test('lists every folder in forms/ once', () => {
    assert.deepEqual(catalog.map((entry) => entry.id).sort(compareText), [...formFolderNames].sort(compareText));
  });
});

describe('loadForm', () => {
  test('returns null for an id that has no form', async () => {
    assert.equal(await loadForm('no-such-form'), null);
  });

  for (const entry of catalog) {
    test(`loads ${entry.id}`, async () => {
      const loadedForm = await loadForm(entry.id);
      assert.ok(loadedForm != null);
      assert.ok(loadedForm.form.steps.length > 0);
      assert.ok(Object.keys(loadedForm.layout).length > 0);
      assert.ok(loadedForm.templateUrl.length > 0);
    });
  }
});

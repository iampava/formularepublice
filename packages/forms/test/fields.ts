// Lookups shared by the tests of the forms, failing the test with a clear message instead of asserting with `!`.
import assert from 'node:assert/strict';
import { getAllFields } from '@formulare/engine/model';
import type { Field, Form } from '@formulare/engine/types';

/** Finds the question of a form by its key, failing the test when the form has none. */
export function getFieldByKey(
  /** The form to look in. */
  form: Form,
  /** The key of the question, as in its answers. */
  fieldKey: string,
): Field {
  const field = getAllFields(form).find((candidate) => candidate.key === fieldKey);
  assert.ok(field, `The form has no field "${fieldKey}"`);
  return field;
}

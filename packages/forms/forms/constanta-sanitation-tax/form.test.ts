import assert from 'node:assert/strict';
import { test } from 'vitest';
import { isVisible, getStepErrors } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import { getFieldByKey } from '../../test/fields';
import { requireValue } from '@formulare/engine/required';
import { loadForm } from '../../load-form';

const { form } = requireValue(await loadForm('constanta-sanitation-tax'), 'the form constanta-sanitation-tax');

const typical: Data = {
  property_street: 'Mircea cel Bătrân', property_number: '10', property_floor: '3', sameAddress: 'yes',
  name: 'Ana Popescu', cnp: '2900101221142', capacity: 'owner', count: '2', livesThere: 'yes', since: '2026-03-01',
  person1_name: 'Ion Popescu', person1_cnp: '1900101221140', person1_relation: 'Soț', signingDate: '2026-03-05',
};
const getTextAt = (data: Data, target: string) => planMarks(form, data).find((m) => m.target === target)?.text;
const isStepShown = (data: Data, stepTitle: string) => {
  const foundStep = form.steps.find((candidateStep) => candidateStep.title === stepTitle);
  assert.ok(foundStep != null, `no step titled ${stepTitle}`);
  return foundStep.show == null || foundStep.show(data);
};
const isFieldVisible = (data: Data, key: string) => isVisible(getFieldByKey(form, key), data);

test('nothing is written until the user answers', () => {
  assert.deepEqual(planMarks(form, form.defaults()), []);
});

test('the address is asked once when it is also the home address', () => {
  assert.equal(getTextAt(typical, 'domicile_city'), 'CONSTANȚA');
  assert.equal(getTextAt(typical, 'domicile_floor'), '3');
  assert.equal(isFieldVisible(typical, 'domicile_street'), false);
  const elsewhere = { ...typical, sameAddress: 'no', domicile_city: 'Năvodari', domicile_street: 'Lungă' };
  assert.equal(getTextAt(elsewhere, 'domicile_city'), 'NĂVODARI');
  assert.equal(getTextAt(elsewhere, 'domicile_street'), 'LUNGĂ');
  assert.equal(getTextAt(elsewhere, 'property_street'), 'MIRCEA CEL BĂTRÂN');
});

test('the taxpayer who lives there is the first person in the table', () => {
  assert.deepEqual(['person1_name', 'person1_relation', 'person2_index', 'person2_name', 'person2_cnp', 'person_count'].map((p) => getTextAt(typical, p)),
    ['ANA POPESCU', 'PROPRIETAR', '2', 'ION POPESCU', '1900101221140', '2']);
  assert.equal(isFieldVisible(typical, 'person2_name'), false);
});

test('an owner who lives elsewhere is not in the table', () => {
  const data = { ...typical, livesThere: 'no', count: '1' };
  assert.equal(getTextAt(data, 'person1_name'), 'ION POPESCU');
  assert.equal(getTextAt(data, 'person2_name'), undefined);
});

test('nobody living there leaves the table empty', () => {
  const data = { ...typical, count: '0' };
  assert.equal(getTextAt(data, 'person_count'), '0');
  assert.equal(getTextAt(data, 'person1_name'), undefined);
  assert.equal(isStepShown(data, 'Cine mai locuiește acolo?'), false);
  assert.equal(isStepShown(typical, 'Cine mai locuiește acolo?'), true);
});

test('more people than rows: the exact number is written and all rows are used', () => {
  const data = { ...typical, count: 'more', exactCount: '6', person2_name: 'A', person3_name: 'B', person4_name: 'C' };
  assert.equal(getTextAt(data, 'person_count'), '6');
  assert.equal(getTextAt(data, 'person4_name'), 'B');
  assert.equal(isFieldVisible(data, 'person4_name'), false);
  assert.ok(form.after(data).some((t) => t.includes('foaie separată')));
});

test('a representative signs, but the declaration keeps the taxpayer\'s data', () => {
  const data = { ...typical, representativeName: 'Dan Ionescu' };
  assert.equal(getTextAt(data, 'representative_name'), undefined);
  assert.equal(getTextAt(data, 'signer_name'), 'ANA POPESCU');
  const represented = { ...data, represented: true };
  assert.equal(getTextAt(represented, 'signer_name'), 'DAN IONESCU');
  assert.equal(getTextAt(represented, 'declarant_name'), 'ANA POPESCU');
});

test('a typical declaration has nothing missing', () => {
  const data = { ...typical, idSeries: 'KZ', idNumber: '123456', idIssuedBy: 'SPCLEP Constanța', idIssuedOn: '2020-01-01' };
  assert.deepEqual(form.steps.flatMap((s) => getStepErrors(s, data)).map((e) => e.field.key), []);
});

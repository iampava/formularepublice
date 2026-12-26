import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getAllFields, isVisible, getStepErrors } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form from './form';

const typicalAnswers: Data = {
  property_street: 'Mircea cel Bătrân', property_number: '10', property_floor: '3', sameAddress: 'yes',
  name: 'Ana Popescu', cnp: '2900101221142', capacity: 'owner', count: '2', livesThere: 'yes', since: '2026-03-01',
  person1_name: 'Ion Popescu', person1_cnp: '1900101221140', person1_relation: 'Soț', signingDate: '2026-03-05',
};
const getTextAt = (answers: Data, target: string) => planMarks(form, answers).find((mark) => mark.target === target)?.text;
const isFieldVisible = (answers: Data, key: string) => isVisible(getAllFields(form).find((field) => field.key === key)!, answers);

test('nothing is written until the user answers', () => {
  assert.deepEqual(planMarks(form, form.defaults()), []);
});

test('the address is asked once when it is also the home address', () => {
  assert.equal(getTextAt(typicalAnswers, 'domicile_city'), 'CONSTANȚA');
  assert.equal(getTextAt(typicalAnswers, 'domicile_floor'), '3');
  assert.equal(isFieldVisible(typicalAnswers, 'domicile_street'), false);
  const elsewhereAnswers = { ...typicalAnswers, sameAddress: 'no', domicile_city: 'Năvodari', domicile_street: 'Lungă' };
  assert.equal(getTextAt(elsewhereAnswers, 'domicile_city'), 'NĂVODARI');
  assert.equal(getTextAt(elsewhereAnswers, 'domicile_street'), 'LUNGĂ');
  assert.equal(getTextAt(elsewhereAnswers, 'property_street'), 'MIRCEA CEL BĂTRÂN');
});

test('the taxpayer who lives there is the first person in the table', () => {
  assert.deepEqual(['person1_name', 'person1_relation', 'person2_index', 'person2_name', 'person2_cnp', 'person_count'].map((pdfName) => getTextAt(typicalAnswers, pdfName)),
    ['ANA POPESCU', 'PROPRIETAR', '2', 'ION POPESCU', '1900101221140', '2']);
  assert.equal(isFieldVisible(typicalAnswers, 'person2_name'), false);
});

test('an owner who lives elsewhere is not in the table', () => {
  const ownerElsewhereAnswers = { ...typicalAnswers, livesThere: 'no', count: '1' };
  assert.equal(getTextAt(ownerElsewhereAnswers, 'person1_name'), 'ION POPESCU');
  assert.equal(getTextAt(ownerElsewhereAnswers, 'person2_name'), undefined);
});

test('nobody living there leaves the table empty', () => {
  const nobodyAnswers = { ...typicalAnswers, count: '0' };
  assert.equal(getTextAt(nobodyAnswers, 'person_count'), '0');
  assert.equal(getTextAt(nobodyAnswers, 'person1_name'), undefined);
  assert.equal(form.steps[4].show!(nobodyAnswers), false);
});

test('more people than rows: the exact number is written and all rows are used', () => {
  const crowdedAnswers = { ...typicalAnswers, count: 'more', exactCount: '6', person2_name: 'A', person3_name: 'B', person4_name: 'C' };
  assert.equal(getTextAt(crowdedAnswers, 'person_count'), '6');
  assert.equal(getTextAt(crowdedAnswers, 'person4_name'), 'B');
  assert.equal(isFieldVisible(crowdedAnswers, 'person4_name'), false);
  assert.ok(form.after(crowdedAnswers).some((afterLine) => afterLine.includes('foaie separată')));
});

test('a representative signs, but the declaration keeps the taxpayer\'s data', () => {
  const representativeAnswers = { ...typicalAnswers, representativeName: 'Dan Ionescu' };
  assert.equal(getTextAt(representativeAnswers, 'representative_name'), undefined);
  assert.equal(getTextAt(representativeAnswers, 'signer_name'), 'ANA POPESCU');
  const representedAnswers = { ...representativeAnswers, represented: true };
  assert.equal(getTextAt(representedAnswers, 'signer_name'), 'DAN IONESCU');
  assert.equal(getTextAt(representedAnswers, 'declarant_name'), 'ANA POPESCU');
});

test('a typical declaration has nothing missing', () => {
  const completeAnswers = { ...typicalAnswers, idSeries: 'KZ', idNumber: '123456', idIssuedBy: 'SPCLEP Constanța', idIssuedOn: '2020-01-01' };
  assert.deepEqual(form.steps.flatMap((step) => getStepErrors(step, completeAnswers)).map((error) => error.field.key), []);
});

import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getStepErrors } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form from './form';

const typical: Data = {
  ...form.defaults(), lastName: 'Popescu', firstName: 'Ana', cnp: '2900101221142', idNumber: '123456', home_city: 'București', home_sector: '6',
  home_street: 'Strada Florilor', home_number: '10', home_building: 'A1', spaceAddress: 'Strada Florilor', spaceNumber: '7', spaceMonths: '12',
  carPlate: 'B 123 ABC', carMake: 'Dacia', carChassis: 'UU1', carMode: 'owned', papers: ['identity', 'loan'], electronicOnly: 'no', signingDate: '2026-03-15',
};
const getTextAt = (data: Data, target: string) => planMarks(form, data).find((mark) => mark.target === target)?.text;
const getTicks = (data: Data) => planMarks(form, data).filter((mark) => mark.tick).map((mark) => mark.target);

test('nothing is ticked until the user answers', () => {
  assert.deepEqual(getTicks(form.defaults()), []);
});

test('the owner of the car is not asked again when it is theirs', () => {
  assert.deepEqual(form.steps.flatMap((step) => getStepErrors(step, typical)), []);
  assert.deepEqual(getTicks(typical), ['car_owned']);
  assert.equal(getTextAt(typical, 'car_owner_name'), 'POPESCU ANA');
  assert.equal(getTextAt(typical, 'car_owner_code'), '2900101221142');
  const borrowed = { ...typical, carMode: 'borrowed', carOwnerName: 'Dan Ionescu', carOwnerCode: '1' };
  assert.deepEqual(getTicks(borrowed), ['car_borrowed']);
  assert.equal(getTextAt(borrowed, 'car_owner_name'), 'DAN IONESCU');
  assert.deepEqual(form.steps.flatMap((step) => getStepErrors(step, { ...typical, carMode: 'leased' })).map((error) => error.field.key), ['carOwnerName', 'carOwnerCode']);
});

test('the loan contract is only a paper for a borrowed car', () => {
  assert.deepEqual(form.attachments(typical), ['Actul de identitate']);
  assert.equal(getTextAt({ ...typical, carMode: 'borrowed' }, 'paper2'), 'CONTRACTUL DE COMODAT');
});

test('the signing date fits the printed ___/___/20___', () => {
  assert.deepEqual(['day', 'month', 'year'].map((part) => getTextAt(typical, `signing_${part}`)), ['15', '03', '26']);
});

test('one tap copies the address of the building', () => {
  const quick = form.steps.flatMap((step) => step.sections.flatMap((section) => section.fields)).find((field) => field.key === 'spaceIsHome')!;
  assert.deepEqual(quick.set!(typical), { spaceAddress: 'Strada Florilor nr. 10, bl. A1' });
});

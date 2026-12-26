import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getStepErrors } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import form from './form';
import { compareText } from '@formulare/engine/sorting';

const typicalAnswers: Data = {
  vehicle1_kind: 'car', vehicle1_power: 'fuel', vehicle1_make: 'Dacia Logan', vehicle1_acquiredOn: '2026-03-01', vehicle1_chassis: 'UU1LSDAAH12345678',
  vehicle1_capacity: '1461', vehicle1_year: '2019', vehicle1_emissions: 'E6',
  owner1_name: 'Ana Popescu', owner1_cnp: '2900101221142', owner1_idSeries: 'KZ', owner1_idNumber: '123456',
  owner1_county: 'Constanța', owner1_city: 'Constanța', owner1_street: 'Mircea cel Bătrân',
  coowners: '0', exempt: 'no', emailOnly: 'no', papers: ['acquisition', 'ids'], signingDate: '2026-03-05',
};
const getMarks = (answers: Data) => planMarks(form, answers);
const getTextAt = (answers: Data, target: string) => getMarks(answers).find((mark) => mark.target === target)?.text;
const getTicks = (answers: Data) => getMarks(answers).filter((mark) => mark.tick).map((mark) => String(mark.target)).sort(compareText);
const getMakes = (answers: Data) => getMarks(answers).map((mark) => String(mark.target)).filter((pdfName) => pdfName.endsWith('_make')).sort(compareText);

test('nothing is written until the user answers', () => {
  assert.deepEqual(getMarks(form.defaults()), []);
});

test('a typical declaration has nothing missing', () => {
  assert.deepEqual(form.steps.flatMap((step) => getStepErrors(step, typicalAnswers)).map((error) => error.field.key), []);
  assert.deepEqual(getTicks(typicalAnswers), ['natural_person', 'owner1_natural_person']);
});

test('the engine capacity decides the table', () => {
  const findMakesForCapacity = (vehicle1_capacity: string) => getMakes({ ...typicalAnswers, vehicle1_capacity });
  for (const [capacity, tableName] of [['1600', 'car1600'], ['1601', 'car2000'], ['2000', 'car2000'], ['2600', 'car2600'], ['3000', 'car3000'], ['3001', 'carOver3000']]) {
    assert.deepEqual(findMakesForCapacity(capacity), [`${tableName}_1_make`], capacity);
  }
  assert.deepEqual(findMakesForCapacity(''), []);
  assert.deepEqual(getMakes({ ...typicalAnswers, vehicle1_kind: 'van', vehicle1_capacity: '2998' }), ['van_1_make']);
});

test('a second vehicle goes to the next row, or to its own table', () => {
  const secondVehicleAnswers = { ...typicalAnswers, vehicle2_kind: 'car', vehicle2_power: 'fuel', vehicle2_make: 'Ford Fiesta', vehicle2_capacity: '1242' };
  assert.deepEqual(getMakes(secondVehicleAnswers), ['car1600_1_make']);
  assert.deepEqual(getMakes({ ...secondVehicleAnswers, second: true }), ['car1600_1_make', 'car1600_2_make']);
  assert.equal(getTextAt({ ...secondVehicleAnswers, second: true }, 'car1600_2_make'), 'FORD FIESTA');
  const trailerAnswers = { ...secondVehicleAnswers, second: true, vehicle2_kind: 'trailer', vehicle2_mass: '750 kg' };
  assert.deepEqual(getMakes(trailerAnswers), ['car1600_1_make', 'trailer_1_make']);
  assert.equal(getTextAt(trailerAnswers, 'trailer_1_total_mass'), '750 KG');
});

test('hybrid and electric cars add what the paper asks about them', () => {
  assert.equal(getTextAt({ ...typicalAnswers, vehicle1_co2: '110' }, 'hybrid_co2'), undefined);
  assert.equal(getTextAt({ ...typicalAnswers, vehicle1_power: 'hybrid', vehicle1_co2: '110' }, 'hybrid_co2'), 'DACIA LOGAN: 110 G/KM');
  const electricAnswers = { ...typicalAnswers, vehicle1_power: 'electric', vehicle1_kilowatts: '33' };
  assert.equal(getTextAt(electricAnswers, 'electric_power'), 'DACIA LOGAN: 33 KW');
  assert.equal(getTextAt(electricAnswers, 'car1600_1_capacity'), undefined);
  assert.deepEqual(getMakes(electricAnswers), ['car1600_1_make']);
});

test('a co-owner at the same address is not asked for it', () => {
  const coownerAnswers = { ...typicalAnswers, coowners: '1', owner2_name: 'Ion Popescu', owner2_sameAddress: 'yes', owner3_name: 'Nimeni' };
  assert.equal(getTextAt(coownerAnswers, 'owner2_street'), 'MIRCEA CEL BĂTRÂN');
  assert.equal(getTextAt(coownerAnswers, 'owner3_name'), undefined);
  assert.ok(getTicks(coownerAnswers).includes('owner2_natural_person') && !getTicks(coownerAnswers).includes('owner3_natural_person'));
  assert.equal(getTextAt({ ...coownerAnswers, coowners: '0' }, 'owner2_street'), undefined);
  assert.equal(getTextAt({ ...coownerAnswers, owner2_sameAddress: 'no', owner2_county: 'București' }, 'owner2_city'), 'BUCUREȘTI');
});

test('e-mail only is ticked on a yes, and then needs an address', () => {
  assert.ok(!getTicks(typicalAnswers).includes('email_only'));
  const emailOnlyAnswers = { ...typicalAnswers, emailOnly: 'yes' };
  assert.ok(getTicks(emailOnlyAnswers).includes('email_only'));
  assert.ok(form.steps.some((step) => getStepErrors(step, emailOnlyAnswers).some((error) => error.field.key === 'owner1_email')));
});

test('papers past the fourth share a line', () => {
  const manyPapersAnswers = { ...typicalAnswers, papers: ['marriage', 'acquisition', 'ids', 'vehicleBook', 'registration'] };
  assert.equal(getTextAt(manyPapersAnswers, 'attachment1'), 'ACTUL DE DOBÂNDIRE, CERTIFICATUL DE CĂSĂTORIE');
  assert.equal(getTextAt(manyPapersAnswers, 'attachment4'), 'CERTIFICATUL DE ÎNMATRICULARE');
});

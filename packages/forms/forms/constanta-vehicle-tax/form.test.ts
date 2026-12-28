import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getStepErrors } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import { compareText } from '@formulare/engine/sorting';
import { requireValue } from '@formulare/engine/required';
import { loadForm } from '../../load-form';

const { form } = requireValue(await loadForm('constanta-vehicle-tax'), 'the form constanta-vehicle-tax');

const typical: Data = {
  vehicle1_kind: 'car', vehicle1_power: 'fuel', vehicle1_make: 'Dacia Logan', vehicle1_acquiredOn: '2026-03-01', vehicle1_chassis: 'UU1LSDAAH12345678',
  vehicle1_capacity: '1461', vehicle1_year: '2019', vehicle1_emissions: 'E6',
  owner1_name: 'Ana Popescu', owner1_cnp: '2900101221142', owner1_idSeries: 'KZ', owner1_idNumber: '123456',
  owner1_county: 'Constanța', owner1_city: 'Constanța', owner1_street: 'Mircea cel Bătrân',
  coowners: '0', exempt: 'no', emailOnly: 'no', papers: ['acquisition', 'ids'], signingDate: '2026-03-05',
};
const getMarks = (data: Data) => planMarks(form, data);
const getTextAt = (data: Data, target: string) => getMarks(data).find((m) => m.target === target)?.text;
const getTicks = (data: Data) => getMarks(data).filter((m) => m.tick).map((m) => String(m.target)).sort(compareText);
const getMakes = (data: Data) => getMarks(data).map((m) => String(m.target)).filter((t) => t.endsWith('_make')).sort(compareText);

test('nothing is written until the user answers', () => {
  assert.deepEqual(getMarks(form.defaults()), []);
});

test('a typical declaration has nothing missing', () => {
  assert.deepEqual(form.steps.flatMap((s) => getStepErrors(s, typical)).map((e) => e.field.key), []);
  assert.deepEqual(getTicks(typical), ['natural_person', 'owner1_natural_person']);
});

test('the engine capacity decides the table', () => {
  const findTable = (vehicle1_capacity: string) => getMakes({ ...typical, vehicle1_capacity });
  const capacityTables: [capacity: string, table: string][] = [['1600', 'car1600'], ['1601', 'car2000'], ['2000', 'car2000'], ['2600', 'car2600'], ['3000', 'car3000'], ['3001', 'carOver3000']];
  for (const [capacity, name] of capacityTables) {
    assert.deepEqual(findTable(capacity), [`${name}_1_make`], capacity);
  }
  assert.deepEqual(findTable(''), []);
  assert.deepEqual(getMakes({ ...typical, vehicle1_kind: 'van', vehicle1_capacity: '2998' }), ['van_1_make']);
});

test('a second vehicle goes to the next row, or to its own table', () => {
  const second = { ...typical, vehicle2_kind: 'car', vehicle2_power: 'fuel', vehicle2_make: 'Ford Fiesta', vehicle2_capacity: '1242' };
  assert.deepEqual(getMakes(second), ['car1600_1_make']);
  assert.deepEqual(getMakes({ ...second, second: true }), ['car1600_1_make', 'car1600_2_make']);
  assert.equal(getTextAt({ ...second, second: true }, 'car1600_2_make'), 'FORD FIESTA');
  const trailer = { ...second, second: true, vehicle2_kind: 'trailer', vehicle2_mass: '750 kg' };
  assert.deepEqual(getMakes(trailer), ['car1600_1_make', 'trailer_1_make']);
  assert.equal(getTextAt(trailer, 'trailer_1_total_mass'), '750 KG');
});

test('hybrid and electric cars add what the paper asks about them', () => {
  assert.equal(getTextAt({ ...typical, vehicle1_co2: '110' }, 'hybrid_co2'), undefined);
  assert.equal(getTextAt({ ...typical, vehicle1_power: 'hybrid', vehicle1_co2: '110' }, 'hybrid_co2'), 'DACIA LOGAN: 110 G/KM');
  const electric = { ...typical, vehicle1_power: 'electric', vehicle1_kilowatts: '33' };
  assert.equal(getTextAt(electric, 'electric_power'), 'DACIA LOGAN: 33 KW');
  assert.equal(getTextAt(electric, 'car1600_1_capacity'), undefined);
  assert.deepEqual(getMakes(electric), ['car1600_1_make']);
});

test('a co-owner at the same address is not asked for it', () => {
  const data = { ...typical, coowners: '1', owner2_name: 'Ion Popescu', owner2_sameAddress: 'yes', owner3_name: 'Nimeni' };
  assert.equal(getTextAt(data, 'owner2_street'), 'MIRCEA CEL BĂTRÂN');
  assert.equal(getTextAt(data, 'owner3_name'), undefined);
  assert.ok(getTicks(data).includes('owner2_natural_person') && !getTicks(data).includes('owner3_natural_person'));
  assert.equal(getTextAt({ ...data, coowners: '0' }, 'owner2_street'), undefined);
  assert.equal(getTextAt({ ...data, owner2_sameAddress: 'no', owner2_county: 'București' }, 'owner2_city'), 'BUCUREȘTI');
});

test('e-mail only is ticked on a yes, and then needs an address', () => {
  assert.ok(!getTicks(typical).includes('email_only'));
  const data = { ...typical, emailOnly: 'yes' };
  assert.ok(getTicks(data).includes('email_only'));
  assert.ok(form.steps.some((s) => getStepErrors(s, data).some((e) => e.field.key === 'owner1_email')));
});

test('papers past the fourth share a line', () => {
  const data = { ...typical, papers: ['marriage', 'acquisition', 'ids', 'vehicleBook', 'registration'] };
  assert.equal(getTextAt(data, 'attachment1'), 'ACTUL DE DOBÂNDIRE, CERTIFICATUL DE CĂSĂTORIE');
  assert.equal(getTextAt(data, 'attachment4'), 'CERTIFICATUL DE ÎNMATRICULARE');
});

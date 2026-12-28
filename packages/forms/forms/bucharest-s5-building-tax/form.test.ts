// Rules of the questions shared by all cities, tested on this office's form.
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getErrorFor, isVisible } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import { getFieldByKey } from '../../test/fields';
import { requireValue } from '@formulare/engine/required';
import { loadForm } from '../../load-form';

const { form } = requireValue(await loadForm('bucharest-s5-building-tax'), 'the form bucharest-s5-building-tax');

const typical: Data = {
  ...form.defaults(), kind: 'flat', home_street: 'Rahovei', home_number: '10', home_building: 'B2', home_floor: '3', home_apartment: '14',
  origin: 'bought', deedNumber: '1234', deedDate: '2026-11-20', deedValue: '450000',
  home_walls: 'fired', installations: ['water', 'sewage', 'electricity', 'heating'], home_year: '1984', bigBlock: 'yes', home_built: '62', extras: ['none'],
  owner1_lastName: 'Popescu', owner1_firstName: 'Ana', owner1_cnp: '2900101221142', coowners: '0', owner1_lives: 'home', owner1_mail: 'own', owner1_emailOnly: 'no',
  owner1_idSeries: 'RK', owner1_idNumber: '123456', owner1_idIssuer: 'SPCLEP Sector 5', owner1_idDate: '2020-02-01',
  exempt: 'no', papers: ['deed', 'plan'], signingDate: '2026-12-01',
};
const getMarks = (data: Data) => Object.fromEntries(planMarks(form, data).map((m) => [String(m.target), m.text ?? true]));
const isFieldVisible = (key: string, data: Data) => isVisible(getFieldByKey(form, key), data);

test('nothing is ticked until the user answers', () => {
  assert.deepEqual(planMarks(form, form.defaults()), []);
});

test('the walls choose the column; "yes" needs all four installations', () => {
  const all = getMarks(typical);
  assert.equal(all.a_installations_yes, true);
  assert.equal(all.a_built, '62');
  assert.equal(all.b_built, undefined);
  const raw = getMarks({ ...typical, home_walls: 'raw', installations: ['water', 'electricity'] });
  assert.equal(raw.b_installations_no, true);
  assert.equal(raw.b_built, '62');
  assert.equal(raw.a_built, undefined);
  assert.equal(raw.a_installations_no, undefined);
  assert.equal(getMarks({ ...typical, installations: ['none'] }).a_installations_no, true);
});

test('annexes and basement rooms go in columns C to F, only while they are ticked', () => {
  const data = { ...typical, annex_walls: 'raw', annex_installations: 'no', annex_built: '20', living_installations: 'yes', living_usable: '30', storage_installations: 'no', storage_usable: '5' };
  for (const place of ['c_built', 'd_built', 'd_installations_no', 'e_usable', 'f_usable']) assert.equal(getMarks(data)[place], undefined, place);
  const ticked = getMarks({ ...data, extras: ['annex', 'living', 'storage'] });
  assert.deepEqual([ticked.c_built, ticked.d_built, ticked.e_usable, ticked.f_usable], [undefined, '20', '30', '5']);
  assert.ok(ticked.d_installations_no && ticked.e_installations_yes && ticked.f_installations_no);
});

test('one of the two areas is enough', () => {
  const usable = getFieldByKey(form, 'home_usable');
  assert.equal(getErrorFor(usable, typical), '');
  assert.notEqual(getErrorFor(usable, { ...typical, home_built: '' }), '');
});

test('a house has no block, entrance, floor or apartment, and is not in a block of flats', () => {
  const house = getMarks({ ...typical, kind: 'house' });
  for (const place of ['home_building', 'home_floor', 'home_apartment', 'owner1_building', 'owner1_mail_apartment', 'big_block_yes']) assert.equal(house[place], undefined, place);
  assert.equal(house.big_block_no, true);
});

test('someone who lives in the home does not type the address again', () => {
  assert.equal(isFieldVisible('owner1_street', typical), false);
  const all = getMarks(typical);
  assert.deepEqual([all.owner1_street, all.owner1_apartment, all.owner1_city, all.owner1_county, all.owner1_country], ['RAHOVEI', '14', 'BUCUREȘTI', 'SECTOR 5', 'ROMÂNIA']);
  assert.deepEqual([all.owner1_mail_street, all.owner1_mail_city], ['RAHOVEI', 'BUCUREȘTI, SECTOR 5']);
  assert.equal(all.owner1_share, '100%');
});

test('spouses: the second owner takes over the first one\'s addresses', () => {
  const data = {
    ...typical, coowners: '1', owner1_share: '1/2', owner1_lives: 'other', owner1_county: 'Iași', owner1_city: 'Pașcani', owner1_street: 'Morii', owner1_number: '7', owner1_mail: 'home',
    owner2_lastName: 'Popescu', owner2_firstName: 'Ion', owner2_cnp: '1900101221140', owner2_lives: 'owner1', owner2_mail: 'owner1', owner2_emailOnly: 'yes', owner2_email: 'ion@example.com', owner2_share: '1/2',
  };
  const both = getMarks(data);
  assert.deepEqual([both.owner2_street, both.owner2_city, both.owner2_county], ['MORII', 'PAȘCANI', 'IAȘI']);
  assert.equal(both.owner2_mail_street, 'RAHOVEI');
  assert.deepEqual([both.owner1_share, both.owner2_share], ['1/2', '1/2']);
  assert.ok(both.owner2_has_cnp && both.owner2_email_only_yes);
  const alone = Object.keys(getMarks({ ...data, coowners: '0' }));
  assert.deepEqual(alone.filter((place) => place.startsWith('owner2')), []);
});

test('someone living abroad gives only the foreign address', () => {
  const abroad = getMarks({ ...typical, owner1_lives: 'abroad', foreignAddress: 'Via Roma 1, Torino, Italia', owner1_mail: 'home' });
  assert.equal(abroad.foreign_address, 'VIA ROMA 1, TORINO, ITALIA');
  assert.equal(abroad.owner1_country, undefined);
  assert.equal(abroad.owner1_mail_street, 'RAHOVEI');
});

test('the identity document is that of the person who signs', () => {
  assert.equal(getMarks(typical).id_number, '123456');
  const data = { ...typical, represented: true, representative_lastName: 'Ionescu', representative_idNumber: '654321', representative_county: 'București', representative_sector: '2' };
  const represented = getMarks(data);
  assert.deepEqual([represented.id_number, represented.id_series, represented.owner1_last_name, represented.representative_county], ['654321', undefined, 'POPESCU', 'SECTOR 2']);
  assert.equal(getMarks({ ...data, represented: false }).representative_last_name, undefined);
  assert.equal(getMarks({ ...data, represented: false }).representative_county, undefined);
});

test('papers that no longer apply are not listed', () => {
  const all = getMarks(typical);
  assert.deepEqual([all.paper1, all.paper2, all.paper3], ['ACTUL DE PROPRIETATE', 'SCHIȚA CLĂDIRII', undefined]);
  assert.equal(getMarks({ ...typical, origin: 'built' }).paper1, 'SCHIȚA CLĂDIRII');
});

import assert from 'node:assert/strict';
import { test } from 'vitest';
import { isVisible, getStepErrors } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import { getFieldByKey } from '../../test/fields';
import { requireValue } from '@formulare/engine/required';
import { loadForm } from '../../load-form';

const { form } = requireValue(await loadForm('land-tax'), 'the form land-tax');

const typical: Data = {
  ...form.defaults(), owner_name: 'Ana Popescu', owner_cnp: '2900101221142', owner_idSeries: 'MZ', owner_idNumber: '123456',
  owner_county: 'Iași', owner_city: 'Iași', owner_street: 'Strada Florilor', owner_number: '10',
  plot1_how: 'acquired', plot1_documentDate: '2026-03-05', plot1_documentNumber: '77', plot1_since: '2026-03-05', plot1_ownership: 'sole',
  plot1_city: 'Iași', plot1_street: 'Strada Florilor', plot1_number: '10', plot1_inside: 'I', plot1_uses: ['buildings'], plot1_area_buildings: '450',
  relief: 'none', papers: ['identity', 'document'], signingDate: '2026-03-15',
};
const getTextAt = (data: Data, target: string) => planMarks(form, data).find((m) => m.target === target)?.text;
const getTargets = (data: Data) => planMarks(form, data).map((m) => String(m.target));
const getUnderlines = (data: Data) => planMarks(form, data).filter((m) => m.text?.startsWith('—') && !String(m.target).endsWith('_strike')).map((m) => m.target);
const isFieldVisible = (key: string, data: Data) => isVisible(getFieldByKey(form, key), data);
const getErrors = (data: Data) => form.steps.filter((s) => !s.show || s.show(data)).flatMap((s) => getStepErrors(s, data)).map((e) => e.field.key);

test('nothing is declared before the user answers', () => {
  assert.deepEqual(getUnderlines(form.defaults()), []);
  assert.deepEqual(planMarks(form, form.defaults()).filter((m) => m.tick), []);
});

test('a typical declaration is complete and fills only the first row', () => {
  assert.deepEqual(getErrors(typical), []);
  assert.equal(getTextAt(typical, 'row1_area_buildings'), '450');
  assert.equal(getTextAt(typical, 'row1_parcel'), 'STRADA FLORILOR NR. 10');
  assert.equal(getTextAt(typical, 'row1_inside'), 'I');
  assert.equal(getTextAt(typical, 'plot1_share'), '1/1');
  assert.deepEqual(getUnderlines(typical), ['plot1_acquired']);
  assert.deepEqual(getTargets(typical).filter((t) => /^(plot|row)[2-5]/.test(t)), []);
});

test('dates go in the printed 20.. blanks, older years are written in full', () => {
  assert.deepEqual(['day', 'month', 'year', 'full_year'].map((p) => getTextAt(typical, `plot1_document_${p}`)), ['05', '03', '26', undefined]);
  const old = { ...typical, plot1_documentDate: '1998-07-01' };
  assert.deepEqual(['day', 'month', 'year', 'full_year'].map((p) => getTextAt(old, `plot1_document_${p}`)), ['01', '07', undefined, '1998']);
  assert.ok(getTextAt(old, 'plot1_document_strike'));
  assert.equal(getTextAt({ ...typical, plot1_since: '2026-0' }, 'plot1_since_day'), undefined);
});

test('areas go under the uses that are still ticked', () => {
  const orchard = { ...typical, plot1_uses: ['orchard'], plot1_area_orchard_young: '300' };
  assert.equal(getTextAt(orchard, 'row1_area_orchard_young'), '300');
  assert.equal(getTextAt(orchard, 'row1_area_buildings'), undefined);
  assert.deepEqual(getErrors(orchard), []);
  assert.deepEqual(getErrors({ ...orchard, plot1_area_orchard_young: '' }), ['plot1_area_orchard_bearing']);
  const water = { ...typical, plot1_uses: ['arable'], plot1_rareUses: ['water'], plot1_area_water_fish: '5', plot1_area_arable: '9' };
  assert.equal(getTextAt(water, 'row1_area_water_fish'), undefined);
  assert.equal(getTextAt({ ...water, plot1_uses: ['arable', 'other'] }, 'row1_area_water_fish'), '5');
});

test('co-owners belong only to land that is owned', () => {
  const couple = { ...typical, plot1_ownership: 'shared', plot1_shareText: '1/2', plot1_coOwners: 'Ion Popescu' };
  assert.equal(getTextAt(couple, 'plot1_co_owners'), 'ION POPESCU');
  assert.equal(getTextAt(couple, 'plot1_share'), '1/2');
  const rented = { ...couple, plot1_how: 'rented' };
  assert.equal(getTextAt(rented, 'plot1_co_owners'), undefined);
  assert.equal(getTextAt(rented, 'plot1_share'), undefined);
  assert.deepEqual(getUnderlines(rented), ['plot1_rented']);
});

test('a second plot shares the town, and disappears when it is no longer declared', () => {
  const two = { ...typical, plot1_more: true, plot2_how: 'use', plot2_inside: 'E', plot2_parcel: 'Tarla 1', plot2_uses: ['arable'], plot2_area_arable: '5000', plot2_more: true, plot3_how: 'use' };
  assert.equal(getTextAt(two, 'plot2_city'), 'IAȘI');
  assert.equal(getTextAt(two, 'row2_parcel'), 'TARLA 1');
  assert.ok(getUnderlines(two).includes('plot3_use'));
  assert.deepEqual(getTargets({ ...two, plot1_more: false }).filter((t) => /^(plot|row)[23]/.test(t)), []);
});

test('the sector replaces the village in Bucharest', () => {
  const data = { ...typical, owner_county: 'București', owner_city: '', owner_sector: '5', plot1_city: 'București', plot1_sector: '6', plot1_village: 'Vechi' };
  assert.equal(getTextAt(data, 'owner_city'), 'BUCUREȘTI');
  assert.equal(getTextAt(data, 'owner_village_or_sector'), 'SECTOR 5');
  assert.equal(getTextAt(data, 'plot1_village_or_sector'), 'SECTOR 6');
  assert.ok(form.after(data).some((t) => t.includes('taxelocale6.ro')));
  assert.ok(!form.after(typical).some((t) => t.includes('taxelocale6.ro')));
});

test('the proxy signs, and is only written if there is one', () => {
  const data = { ...typical, proxy_name: 'Dan Ionescu', proxy_county: 'Iași', proxy_city: 'Miroslava', proxy_village: 'Balciu', papers: ['mandate'] };
  assert.equal(getTextAt(data, 'proxy_name'), undefined);
  assert.equal(getTextAt(data, 'signing_name'), 'ANA POPESCU');
  assert.deepEqual(form.attachments(data), []);
  const represented = { ...data, represented: true };
  assert.equal(getTextAt(represented, 'signing_name'), 'DAN IONESCU');
  assert.equal(getTextAt(represented, 'proxy_city'), 'BALCIU, MIROSLAVA');
  assert.deepEqual(form.attachments(represented), ['Împuternicirea']);
});

test('e-mail only is ticked just for yes, and asked only with an address', () => {
  assert.equal(isFieldVisible('emailOnly', typical), false);
  assert.ok(getTargets({ ...typical, owner_email: 'ana@example.com', emailOnly: 'yes' }).includes('email_only'));
  assert.ok(!getTargets({ ...typical, owner_email: 'ana@example.com', emailOnly: 'no' }).includes('email_only'));
  assert.ok(!getTargets({ ...typical, emailOnly: 'yes' }).includes('email_only'));
});

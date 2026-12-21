import { test } from 'vitest';
import assert from 'node:assert/strict';
import form, { lei, previousMonth, totalIncome } from './form';
import { allFields, isVisible, optionsFor } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';

const marks = (data: Data) => planMarks(form, { ...form.defaults(), ...data });
const text = (data: Data, target: string) => marks(data).find((m) => m.target === target)?.text;
const ticks = (data: Data) => marks(data).filter((m) => m.tick).map((m) => String(m.target));
const visible = (data: Data, key: string) => isVisible(allFields(form).find((f) => f.key === key)!, { ...form.defaults(), ...data });

test('an untouched form declares nothing', () => {
  assert.deepEqual(ticks({}).filter((t) => !t.endsWith('.citizenRo')), []);
  assert.ok(!ticks({ role: 'own' }).some((t) => /^(partner|child|adult|assets|farm|consent|bankSavings)/.test(t)));
});

test('the applicant is repeated as beneficiary, unless applying for someone else', () => {
  const data = { applicant_lastName: 'Popescu', applicant_issuedOn: '2021-03-09', applicant_street: 'Unu', beneficiary_lastName: 'Ionescu', beneficiary_street: 'Doi', beneficiary_issuedOn: '2020-01-02' };
  const own = { ...data, role: 'family' };
  assert.equal(text(own, 'beneficiary.lastName'), 'POPESCU');
  assert.equal(text(own, 'beneficiary.issuedOn'), '09032021');
  assert.equal(text(own, 'beneficiary.street'), 'UNU');
  const other = { ...data, role: 'other' };
  assert.equal(text(other, 'beneficiary.lastName'), 'IONESCU');
  assert.equal(text(other, 'beneficiary.issuedOn'), '02012020');
  assert.equal(text(other, 'beneficiary.street'), 'DOI');
  assert.equal(text({ ...other, sameAddress: true }, 'beneficiary.street'), 'UNU');
});

test('answers about people no longer in the family are not printed', () => {
  const family = { role: 'family', members: ['partner', 'children', 'adults'], childrenCount: '2', adultsCount: '1', partner_lastName: 'Pop', partner_issuedOn: '2021-01-01', partner_income: '900',
    child2_lastName: 'Pop', disability: ['child2'] };
  assert.equal(text(family, 'family.adults'), '3');
  assert.equal(text(family, 'family.children'), '2');
  assert.ok(ticks(family).includes('child2.disabilityYes') && ticks(family).includes('partner.disabilityNo') && ticks(family).includes('adult1.disabilityNo'));
  const alone = { ...family, role: 'own' };
  assert.ok(!marks(alone).some((m) => /^(partner|child|adult|family)/.test(String(m.target))));
  assert.ok(!ticks(alone).some((t) => t.includes('disability'))); // the only tick left was about the child
});

test('the disability checklist offers only this family', () => {
  const field = allFields(form).find((f) => f.key === 'disability')!;
  const offered = (d: Data) => optionsFor(field, d).map((o) => o.value);
  assert.deepEqual(offered({ role: 'own' }), ['none', 'applicant']);
  assert.deepEqual(offered({ role: 'other', members: ['children'], childrenCount: '1' }), ['none', 'beneficiary', 'child1']);
  assert.ok(ticks({ role: 'own', disability: ['applicant'] }).includes('beneficiary.disabilityYes'));
});

test('amounts', () => {
  assert.deepEqual(['2500', '2.500', '2500,50 lei', '0', '1.234.567', '12.5'].map(lei), [2500, 2500, 2501, 0, 1234567, 13]);
  assert.deepEqual(['', 'zero', '2,500', '-5', undefined].map(lei), [undefined, undefined, undefined, undefined, undefined]);
});

test('the family total adds up, and waits for every adult', () => {
  const data = { role: 'family', members: ['partner'], applicant_income: '1.800', partner_income: '0' };
  assert.equal(text(data, 'beneficiary.income'), '1800');
  assert.equal(text({ ...data, role: 'other', beneficiary_income: '700' }, 'beneficiary.income'), '700');
  assert.equal(totalIncome(data), 1800);
  assert.equal(totalIncome({ ...data, extraIncome: '200' }), 2000);
  assert.equal(totalIncome({ ...data, partner_income: '' }), undefined);
  assert.equal(text(data, 'partner.income'), '0');
  assert.equal(text(data, 'income.total'), '1800');
});

test('income is for the month before signing', () => {
  assert.deepEqual(previousMonth({ signedOn: '2026-01-15' }), { month: 'decembrie', year: 2025 });
  assert.equal(text({ signedOn: '2026-10-05' }, 'income.month'), 'SEPTEMBRIE');
  assert.equal(text({ signedOn: '2026-10-05' }, 'month'), 'SEPTEMBRIE 2026');
  assert.equal(text({ signedOn: '05.1' }, 'income.month'), undefined);
});

test('the assets checklist answers three questions on paper', () => {
  const only = (d: Data) => ticks(d).filter((t) => /^(assets|farm|bankSavings)/.test(t)).sort();
  assert.deepEqual(only({ assets: ['none'] }), ['assets.no', 'farm.no']);
  assert.deepEqual(only({ assets: ['savings'] }), ['assets.no', 'bankSavings', 'farm.no']);
  assert.deepEqual(only({ assets: ['land', 'farming'] }), ['assets.land', 'assets.yes', 'farm.yes']);
});

test('heating contracts and payment are asked only when they matter', () => {
  const gas = { heating: ['gas'], homeModel: 'flat' };
  assert.ok(visible({ ...gas, benefits: ['heating'] }, 'gas_code'));
  assert.ok(!visible({ ...gas, benefits: ['vmi'] }, 'gas_code'));
  assert.ok(!visible({ ...gas, homeModel: 'none', benefits: ['heating'] }, 'gas_code'));
  assert.ok(!visible({ ...gas, benefits: ['heating'] }, 'payment'));
  assert.ok(visible({ ...gas, benefits: ['vmi'] }, 'payment'));
  assert.ok(visible({ ...gas, heating: ['solid'], benefits: ['heating'] }, 'payment'));
});

import { test } from 'vitest';
import assert from 'node:assert/strict';
import { isVisible, getOptionsFor } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import { compareText } from '@formulare/engine/sorting';
import { getFieldByKey } from '../../test/fields';
import { requireValue } from '@formulare/engine/required';
import { loadForm } from '../../load-form';

const { form } = requireValue(await loadForm('minimum-income-heating'), 'the form minimum-income-heating');

const getMarks = (data: Data) => planMarks(form, { ...form.defaults(), ...data });
const getTextAt = (data: Data, target: string) => getMarks(data).find((m) => m.target === target)?.text;
const getTicks = (data: Data) => getMarks(data).filter((m) => m.tick).map((m) => String(m.target));
const isFieldVisible = (data: Data, key: string) => isVisible(getFieldByKey(form, key), { ...form.defaults(), ...data });

test('an untouched form declares nothing', () => {
  assert.deepEqual(getTicks({}).filter((t) => !t.endsWith('.citizenRo')), []);
  assert.ok(!getTicks({ role: 'own' }).some((t) => /^(partner|child|adult|assets|farm|consent|bankSavings)/.test(t)));
});

test('the applicant is repeated as beneficiary, unless applying for someone else', () => {
  const data = { applicant_lastName: 'Popescu', applicant_issuedOn: '2021-03-09', applicant_street: 'Unu', beneficiary_lastName: 'Ionescu', beneficiary_street: 'Doi', beneficiary_issuedOn: '2020-01-02' };
  const own = { ...data, role: 'family' };
  assert.equal(getTextAt(own, 'beneficiary.lastName'), 'POPESCU');
  assert.equal(getTextAt(own, 'beneficiary.issuedOn'), '09032021');
  assert.equal(getTextAt(own, 'beneficiary.street'), 'UNU');
  const other = { ...data, role: 'other' };
  assert.equal(getTextAt(other, 'beneficiary.lastName'), 'IONESCU');
  assert.equal(getTextAt(other, 'beneficiary.issuedOn'), '02012020');
  assert.equal(getTextAt(other, 'beneficiary.street'), 'DOI');
  assert.equal(getTextAt({ ...other, sameAddress: true }, 'beneficiary.street'), 'UNU');
});

test('answers about people no longer in the family are not printed', () => {
  const family = { role: 'family', members: ['partner', 'children', 'adults'], childrenCount: '2', adultsCount: '1', partner_lastName: 'Pop', partner_issuedOn: '2021-01-01', partner_income: '900',
    child2_lastName: 'Pop', disability: ['child2'] };
  assert.equal(getTextAt(family, 'family.adults'), '3');
  assert.equal(getTextAt(family, 'family.children'), '2');
  assert.ok(getTicks(family).includes('child2.disabilityYes') && getTicks(family).includes('partner.disabilityNo') && getTicks(family).includes('adult1.disabilityNo'));
  const alone = { ...family, role: 'own' };
  assert.ok(!getMarks(alone).some((m) => /^(partner|child|adult|family)/.test(String(m.target))));
  assert.ok(!getTicks(alone).some((t) => t.includes('disability'))); // the only tick left was about the child
});

test('the disability checklist offers only this family', () => {
  const field = getFieldByKey(form, 'disability');
  const getOfferedOptions = (d: Data) => getOptionsFor(field, d).map((o) => o.value);
  assert.deepEqual(getOfferedOptions({ role: 'own' }), ['none', 'applicant']);
  assert.deepEqual(getOfferedOptions({ role: 'other', members: ['children'], childrenCount: '1' }), ['none', 'beneficiary', 'child1']);
  assert.ok(getTicks({ role: 'own', disability: ['applicant'] }).includes('beneficiary.disabilityYes'));
});

test('amounts', () => {
  const getPrintedPartnerIncome = (partnerIncome: string | null) => getTextAt({ role: 'family', members: ['partner'], partner_income: partnerIncome }, 'partner.income');
  assert.deepEqual(['2500', '2.500', '2500,50 lei', '0', '1.234.567', '12.5'].map(getPrintedPartnerIncome), ['2500', '2500', '2501', '0', '1234567', '13']);
  assert.deepEqual(['', 'zero', '2,500', '-5', null].map(getPrintedPartnerIncome), [undefined, undefined, undefined, undefined, undefined]);
});

test('the family total adds up, and waits for every adult', () => {
  const data = { role: 'family', members: ['partner'], applicant_income: '1.800', partner_income: '0' };
  assert.equal(getTextAt(data, 'beneficiary.income'), '1800');
  assert.equal(getTextAt({ ...data, role: 'other', beneficiary_income: '700' }, 'beneficiary.income'), '700');
  assert.equal(getTextAt(data, 'income.total'), '1800');
  assert.equal(getTextAt({ ...data, extraIncome: '200' }, 'income.total'), '2000');
  assert.equal(getTextAt({ ...data, partner_income: '' }, 'income.total'), undefined);
  assert.equal(getTextAt(data, 'partner.income'), '0');
});

test('income is for the month before signing', () => {
  assert.equal(getTextAt({ signedOn: '2026-01-15' }, 'income.month'), 'DECEMBRIE');
  assert.equal(getTextAt({ signedOn: '2026-01-15' }, 'month'), 'DECEMBRIE 2025');
  assert.equal(getTextAt({ signedOn: '2026-10-05' }, 'income.month'), 'SEPTEMBRIE');
  assert.equal(getTextAt({ signedOn: '2026-10-05' }, 'month'), 'SEPTEMBRIE 2026');
  assert.equal(getTextAt({ signedOn: '05.1' }, 'income.month'), undefined);
});

test('the assets checklist answers three questions on paper', () => {
  const getAssetTicks = (d: Data) => getTicks(d).filter((t) => /^(assets|farm|bankSavings)/.test(t)).sort(compareText);
  assert.deepEqual(getAssetTicks({ assets: ['none'] }), ['assets.no', 'farm.no']);
  assert.deepEqual(getAssetTicks({ assets: ['savings'] }), ['assets.no', 'bankSavings', 'farm.no']);
  assert.deepEqual(getAssetTicks({ assets: ['land', 'farming'] }), ['assets.land', 'assets.yes', 'farm.yes']);
});

test('heating contracts and payment are asked only when they matter', () => {
  const gas = { heating: ['gas'], homeModel: 'flat' };
  assert.ok(isFieldVisible({ ...gas, benefits: ['heating'] }, 'gas_code'));
  assert.ok(!isFieldVisible({ ...gas, benefits: ['vmi'] }, 'gas_code'));
  assert.ok(!isFieldVisible({ ...gas, homeModel: 'none', benefits: ['heating'] }, 'gas_code'));
  assert.ok(!isFieldVisible({ ...gas, benefits: ['heating'] }, 'payment'));
  assert.ok(isFieldVisible({ ...gas, benefits: ['vmi'] }, 'payment'));
  assert.ok(isFieldVisible({ ...gas, heating: ['solid'], benefits: ['heating'] }, 'payment'));
});

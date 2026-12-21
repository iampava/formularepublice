import assert from 'node:assert/strict';
import { test } from 'vitest';
import { allFields, answer, isVisible } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import * as validators from '@formulare/engine/validators';
import form, { incomeTotal, situation } from './form';
import { wrap } from './text';

const field = (key: string) => allFields(form).find((f) => f.key === key)!;
const marks = (data: Data) => planMarks(form, { ...form.defaults(), ...data });
const textAt = (data: Data, target: string) => marks(data).find((m) => m.target === target)?.text;
const ticks = (data: Data) => marks(data).filter((m) => m.tick).map((m) => m.target).sort();
const withChecksum = (c: string) => [...'0123456789'].map((x) => c + x).find((x) => !validators.cnp(x))!;

test('nothing is ticked or declared before the user answers', () => {
  assert.deepEqual(ticks({}), []);
  assert.equal(textAt({}, 'income_total'), undefined);
  assert.equal(textAt({}, 'asset_line1'), undefined);
});

test('who the aid is for sets the capacity and the household', () => {
  assert.deepEqual(ticks({ forWhom: 'self' }), ['capacity_alone', 'family_alone']);
  assert.deepEqual(ticks({ forWhom: 'family' }), ['capacity_family', 'capacity_representative', 'family_members']);
  assert.deepEqual(ticks({ forWhom: 'other' }), ['capacity_person', 'capacity_representative']);
  assert.deepEqual(ticks({ forWhom: 'other', representedHousehold: 'alone' }), ['capacity_person', 'capacity_representative', 'family_alone']);
});

test('the description is wrapped over the lines without losing words', () => {
  const data = { aid: ['money', 'funeral'], deceased: 'Ion Pop, tatăl meu', deathDate: '2026-12-03', whatHappened: 'A ars casa', neededFor: 'reparații '.repeat(60) };
  const written = [1, 2, 3, 4, 5, 6].map((i) => textAt(data, `situation_line${i}`)).filter(Boolean).join(' ');
  assert.equal(written, situation(data).replace(/\s+/g, ' ').toLocaleUpperCase('ro'));
  assert.match(situation(data), /Data decesului: 03\.12\.2026\./);
  assert.ok(isVisible(field('situationLong'), data));
  assert.ok(!situation({ ...data, aid: ['money'] }).includes('Ion Pop')); // hidden answers stay out
  assert.deepEqual(wrap('', 6, 66), []);
});

test('a represented person is named in the description', () => {
  assert.equal(situation({ forWhom: 'other', representedName: 'Maria Pop' }), 'Cererea este pentru: Maria Pop.');
  assert.equal(situation({ forWhom: 'self', representedName: 'Maria Pop' }), '');
});

test('amounts are read the way people write them and added up', () => {
  const data = { forWhom: 'self', applicant_surname: 'Pop', applicant_givenName: 'Ana', incomes: ['salary', 'pension'], income_salary_amount: '2.500', income_pension_amount: '1200,50' };
  assert.equal(incomeTotal(data), '3700,50');
  assert.equal(incomeTotal({ ...data, income_pension_amount: '' }), undefined);
  assert.equal(incomeTotal({ incomes: ['none'] }), '0');
  assert.equal([1, 2].map((i) => textAt(data, `income_line${i}`)).join(' '), 'SALARIU 2500 LEI (POP ANA); PENSIE 1200,50 LEI (POP ANA)');
});

test('family size is suggested, and stays as the user corrects it', () => {
  let data: Data = { ...form.defaults(), forWhom: 'family' };
  data = answer(field('marital'), 'married', data);
  data = answer(field('childCount'), '2', data);
  assert.equal(data.familySize, '4');
  data = answer(field('marital'), 'widowed', data);
  assert.equal(data.familySize, '3');
  assert.equal(answer(field('childCount'), '0', data).familySize, ''); // other relatives: ask
  data = answer(field('familySize'), '5', data);
  data = answer(field('childCount'), '1', data);
  assert.equal(data.familySize, '5');
});

test('partner and children disappear from the PDF when they do not apply', () => {
  const data = { forWhom: 'family', marital: 'married', childCount: '1', idAddress_street: 'Unu', partnerSameAddress: 'yes', partner_surname: 'Pop', partner_issuedOn: '2020-02-01',
    child1_idType: 'CN', child1_idSeries: 'NR', child1_idNumber: '123456', child2_surname: 'Ascuns' };
  assert.equal(textAt(data, 'partnerAddress_street'), 'UNU');
  assert.equal(textAt(data, 'partner_issuedOn'), '01022020');
  assert.equal(textAt(data, 'child1_document'), 'CN NR 123456');
  assert.equal(textAt(data, 'child2_surname'), undefined);
  const single = { ...data, forWhom: 'self' };
  assert.deepEqual(marks(single).filter((m) => /^(partner|child)/.test(String(m.target))), []);
});

test('the child document is suggested from the age in the CNP', () => {
  const year = new Date().getFullYear() % 100;
  const suggest = (yy: number) => field('child1_cnp').fills!(withChecksum(`5${String(yy).padStart(2, '0')}010122001`), {}).child1_idType;
  assert.equal(suggest(year - 5), 'CN');
  assert.equal(suggest(year - 15), 'CI');
});

test('the consent page gets only identification data', () => {
  const data = { applicant_surname: 'Pop', applicant_givenName: 'Ana', idAddress_street: 'Bd. Unirii', idAddress_number: '5', signedOn: '2026-12-21' };
  assert.equal(textAt(data, 'consent_name'), 'POP ANA');
  assert.equal(textAt(data, 'consent_address'), 'IAȘI, BD. UNIRII, NR. 5, JUD. IAȘI');
  assert.equal(textAt(data, 'consent_date'), '21.12.2026');
  assert.equal(textAt(data, 'signature'), undefined);
});

test('no assets is written only when the user says so', () => {
  assert.equal(textAt({ hasAssets: 'no' }, 'asset_line1'), 'FĂRĂ BUNURI');
  assert.equal(textAt({ hasAssets: 'yes', asset1: 'Garsonieră' }, 'asset_line1'), 'GARSONIERĂ');
});

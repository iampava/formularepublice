import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getAllFields, applyAnswer, isVisible } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import { validators } from '@formulare/engine/validators';
import form, { getIncomeTotal, describeSituation } from './form';
import { wrap } from './text';
import { compareText } from '@formulare/engine/sorting';

const findField = (key: string) => getAllFields(form).find((field) => field.key === key)!;
const getMarks = (data: Data) => planMarks(form, { ...form.defaults(), ...data });
const getTextAt = (data: Data, target: string) => getMarks(data).find((mark) => mark.target === target)?.text;
const getTicks = (data: Data) => getMarks(data).filter((mark) => mark.tick).map((mark) => String(mark.target)).sort(compareText);
const addChecksum = (cnpStart: string) => [...'0123456789'].map((digit) => cnpStart + digit).find((cnp) => !validators.cnp(cnp))!;

test('nothing is ticked or declared before the user answers', () => {
  assert.deepEqual(getTicks({}), []);
  assert.equal(getTextAt({}, 'income_total'), undefined);
  assert.equal(getTextAt({}, 'asset_line1'), undefined);
});

test('who the aid is for sets the capacity and the household', () => {
  assert.deepEqual(getTicks({ forWhom: 'self' }), ['capacity_alone', 'family_alone']);
  assert.deepEqual(getTicks({ forWhom: 'family' }), ['capacity_family', 'capacity_representative', 'family_members']);
  assert.deepEqual(getTicks({ forWhom: 'other' }), ['capacity_person', 'capacity_representative']);
  assert.deepEqual(getTicks({ forWhom: 'other', representedHousehold: 'alone' }), ['capacity_person', 'capacity_representative', 'family_alone']);
});

test('the description is wrapped over the lines without losing words', () => {
  const data = { aid: ['money', 'funeral'], deceased: 'Ion Pop, tatăl meu', deathDate: '2026-12-03', whatHappened: 'A ars casa', neededFor: 'reparații '.repeat(60) };
  const written = [1, 2, 3, 4, 5, 6].map((lineNumber) => getTextAt(data, `situation_line${lineNumber}`)).filter(Boolean).join(' ');
  assert.equal(written, describeSituation(data).replace(/\s+/g, ' ').toLocaleUpperCase('ro'));
  assert.match(describeSituation(data), /Data decesului: 03\.12\.2026\./);
  assert.ok(isVisible(findField('situationLong'), data));
  assert.ok(!describeSituation({ ...data, aid: ['money'] }).includes('Ion Pop')); // hidden answers stay out
  assert.deepEqual(wrap('', 6, 66), []);
});

test('a represented person is named in the description', () => {
  assert.equal(describeSituation({ forWhom: 'other', representedName: 'Maria Pop' }), 'Cererea este pentru: Maria Pop.');
  assert.equal(describeSituation({ forWhom: 'self', representedName: 'Maria Pop' }), '');
});

test('amounts are read the way people write them and added up', () => {
  const data = { forWhom: 'self', applicant_surname: 'Pop', applicant_givenName: 'Ana', incomes: ['salary', 'pension'], income_salary_amount: '2.500', income_pension_amount: '1200,50' };
  assert.equal(getIncomeTotal(data), '3700,50');
  assert.equal(getIncomeTotal({ ...data, income_pension_amount: '' }), undefined);
  assert.equal(getIncomeTotal({ incomes: ['none'] }), '0');
  assert.equal([1, 2].map((lineNumber) => getTextAt(data, `income_line${lineNumber}`)).join(' '), 'SALARIU 2500 LEI (POP ANA); PENSIE 1200,50 LEI (POP ANA)');
});

test('family size is suggested, and stays as the user corrects it', () => {
  let data: Data = { ...form.defaults(), forWhom: 'family' };
  data = applyAnswer(findField('marital'), 'married', data);
  data = applyAnswer(findField('childCount'), '2', data);
  assert.equal(data.familySize, '4');
  data = applyAnswer(findField('marital'), 'widowed', data);
  assert.equal(data.familySize, '3');
  assert.equal(applyAnswer(findField('childCount'), '0', data).familySize, ''); // other relatives: ask
  data = applyAnswer(findField('familySize'), '5', data);
  data = applyAnswer(findField('childCount'), '1', data);
  assert.equal(data.familySize, '5');
});

test('partner and children disappear from the PDF when they do not apply', () => {
  const data = { forWhom: 'family', marital: 'married', childCount: '1', idAddress_street: 'Unu', partnerSameAddress: 'yes', partner_surname: 'Pop', partner_issuedOn: '2020-02-01',
    child1_idType: 'CN', child1_idSeries: 'NR', child1_idNumber: '123456', child2_surname: 'Ascuns' };
  assert.equal(getTextAt(data, 'partnerAddress_street'), 'UNU');
  assert.equal(getTextAt(data, 'partner_issuedOn'), '01022020');
  assert.equal(getTextAt(data, 'child1_document'), 'CN NR 123456');
  assert.equal(getTextAt(data, 'child2_surname'), undefined);
  const singleAnswers = { ...data, forWhom: 'self' };
  assert.deepEqual(getMarks(singleAnswers).filter((mark) => /^(partner|child)/.test(String(mark.target))), []);
});

test('the child document is suggested from the age in the CNP', () => {
  const shortYear = new Date().getFullYear() % 100;
  const suggestDocument = (birthShortYear: number) => findField('child1_cnp').fills!(addChecksum(`5${String(birthShortYear).padStart(2, '0')}010122001`), {}).child1_idType;
  assert.equal(suggestDocument(shortYear - 5), 'CN');
  assert.equal(suggestDocument(shortYear - 15), 'CI');
});

test('the consent page gets only identification data', () => {
  const data = { applicant_surname: 'Pop', applicant_givenName: 'Ana', idAddress_street: 'Bd. Unirii', idAddress_number: '5', signedOn: '2026-12-21' };
  assert.equal(getTextAt(data, 'consent_name'), 'POP ANA');
  assert.equal(getTextAt(data, 'consent_address'), 'IAȘI, BD. UNIRII, NR. 5, JUD. IAȘI');
  assert.equal(getTextAt(data, 'consent_date'), '21.12.2026');
  assert.equal(getTextAt(data, 'signature'), undefined);
});

test('no assets is written only when the user says so', () => {
  assert.equal(getTextAt({ hasAssets: 'no' }, 'asset_line1'), 'FĂRĂ BUNURI');
  assert.equal(getTextAt({ hasAssets: 'yes', asset1: 'Garsonieră' }, 'asset_line1'), 'GARSONIERĂ');
});

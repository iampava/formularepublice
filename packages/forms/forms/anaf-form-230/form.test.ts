import { test } from 'vitest';
import assert from 'node:assert/strict';
import form, { isValidOrgTaxId, getSuggestedYear } from './form';
import { getAllFields, applyAnswer, isVisible } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import { compareText } from '@formulare/engine/sorting';

const findField = (key: string) => getAllFields(form).find((field) => field.key === key)!;
const getTextAt = (data: Data, target: string) => planMarks(form, data).find((mark) => mark.target === target)?.text;
const getTicks = (data: Data) => planMarks(form, data).filter((mark) => mark.tick).map((mark) => String(mark.target)).sort(compareText);
const countShownSteps = (data: Data) => form.steps.filter((step) => !step.show || step.show(data)).length;

const organisationAnswers = { orgName: 'Asociația Exemplu', orgTaxIdInput: 'RO 14399840', orgIban: 'RO49 AAAA 1B31 0075 9384 0000' };
const typicalAnswers: Data = { ...form.defaults(), special: ['none'], ...organisationAnswers, percent: 'max', cnp: '1800101221144' };

test('suggests the year whose deadline has not passed', () => {
  assert.equal(getSuggestedYear(new Date(2026, 0, 10)), '2025');
  assert.equal(getSuggestedYear(new Date(2026, 4, 25)), '2025');
  assert.equal(getSuggestedYear(new Date(2026, 4, 26)), '2026');
});

test('nothing is declared or chosen before the user answers', () => {
  assert.deepEqual(getTicks(form.defaults()), []);
  for (const key of ['orgYears', 'orgConsent', 'percent', 'special']) assert.equal(form.defaults()[key], undefined);
  assert.deepEqual(getTicks(typicalAnswers), ['org']); // neither 2 years nor consent
});

test('one organisation: page 1 only', () => {
  assert.equal(getTextAt(typicalAnswers, 'orgPercent'), '3,5');
  assert.equal(getTextAt(typicalAnswers, 'orgTaxId'), '14399840');
  assert.equal(getTextAt(typicalAnswers, 'taxId'), '1800101221144');
  assert.deepEqual(getTicks({ ...typicalAnswers, orgYears: 'one', orgConsent: 'no' }), ['org']);
  assert.deepEqual(getTicks({ ...typicalAnswers, orgYears: 'two', orgConsent: 'yes' }), ['org', 'orgConsent', 'orgTwoYears']);
  assert.equal(getTextAt({ ...typicalAnswers, percent: 'less', percentLess: '2' }, 'orgPercent'), '2');
  assert.ok(planMarks(form, typicalAnswers).every((mark) => !/^(annex|org2)/.test(String(mark.target))));
  assert.equal(countShownSteps(typicalAnswers), 6);
});

test('two organisations fill in the annex and never exceed 3.5%', () => {
  const data: Data = { ...typicalAnswers, special: ['split'], org2Name: 'Parohia Exemplu', org2TaxIdInput: '14399840' };
  for (const { value } of findField('percentSplit').options!) {
    const shares = ['orgPercent', 'org2Percent'].map((target) => Number(getTextAt({ ...data, percentSplit: value }, target)!.replace(',', '.')));
    assert.equal(shares[0] + shares[1], 3.5);
  }
  assert.equal(getTextAt(data, 'orgPercent'), undefined); // the single-organisation answer is dropped
  assert.equal(getTextAt(data, 'annexTaxId'), '1800101221144');
  assert.equal(getTextAt(data, 'annexYear'), data.year);
  assert.deepEqual(['annexNumber', 'annexFrom', 'annexTo'].map((target) => getTextAt(data, target)), ['1', '1', '1']);
  assert.ok(getTicks(data).includes('org2'));
});

test('a scholarship alone leaves the organisation section empty', () => {
  const data = { ...typicalAnswers, special: ['scholarship'], alsoOrg: 'no', scholarshipAmount: '500' };
  assert.deepEqual(getTicks(data), ['scholarship']);
  assert.equal(getTextAt(data, 'orgName'), undefined);
  assert.equal(getTextAt(data, 'orgPercent'), undefined);
  assert.deepEqual(getTicks({ ...data, alsoOrg: 'yes' }), ['org', 'scholarship']);
  assert.equal(form.attachments(data).length, 2);
});

test('county or sector', () => {
  assert.equal(getTextAt({ home_county: 'Iași', home_city: 'Pașcani', home_sector: '3' }, 'countyOrSector'), 'IAȘI');
  let data: Data = applyAnswer(findField('home_county'), 'București', {});
  assert.equal(data.home_city, 'București');
  data = { ...data, home_sector: '3' };
  assert.equal(getTextAt(data, 'countyOrSector'), 'SECTOR 3');
  assert.equal(applyAnswer(findField('home_county'), 'Iași', data).home_city, '');
});

test("a proxy's tax ID is aligned to the right", () => {
  const data = { special: ['proxy'], proxyTaxIdInput: 'RO14399840' };
  const [proxyMark, ...otherMarks] = planMarks(form, data).filter((mark) => mark.text === '14399840');
  assert.equal(otherMarks.length, 0);
  assert.ok(typeof proxyMark.target === 'object');
  assert.equal(proxyMark.target.cells, 8);
  assert.ok(Math.abs(proxyMark.target.x + proxyMark.target.w - 572.3) < 0.5);
  assert.equal(getTextAt({ ...data, proxyTaxIdInput: '1800101221144' }, 'proxyTaxId'), '1800101221144');
  assert.equal(getTextAt({ special: ['none'], proxyTaxIdInput: '1800101221144' }, 'proxyTaxId'), undefined);
});

test('a mistyped organisation tax ID is pointed out', () => {
  assert.ok(isValidOrgTaxId('RO 14399840'));
  assert.ok(!isValidOrgTaxId('14399841'));
  assert.ok(isVisible(findField('orgTaxIdWarning'), { ...typicalAnswers, orgTaxIdInput: '14399841' }));
  assert.ok(!isVisible(findField('orgTaxIdWarning'), typicalAnswers));
});

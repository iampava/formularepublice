import { test } from 'vitest';
import assert from 'node:assert/strict';
import form, { isValidOrgTaxId, suggestedYear } from './form';
import { allFields, answer, isVisible } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';

const field = (key: string) => allFields(form).find((f) => f.key === key)!;
const textAt = (data: Data, target: string) => planMarks(form, data).find((m) => m.target === target)?.text;
const ticks = (data: Data) => planMarks(form, data).filter((m) => m.tick).map((m) => m.target).sort();
const titles = (data: Data) => form.steps.filter((s) => !s.show || s.show(data)).length;

const org = { orgName: 'Asociația Exemplu', orgTaxIdInput: 'RO 14399840', orgIban: 'RO49 AAAA 1B31 0075 9384 0000' };
const typical: Data = { ...form.defaults(), special: ['none'], ...org, percent: 'max', cnp: '1800101221144' };

test('suggests the year whose deadline has not passed', () => {
  assert.equal(suggestedYear(new Date(2026, 0, 10)), '2025');
  assert.equal(suggestedYear(new Date(2026, 4, 25)), '2025');
  assert.equal(suggestedYear(new Date(2026, 4, 26)), '2026');
});

test('nothing is declared or chosen before the user answers', () => {
  assert.deepEqual(ticks(form.defaults()), []);
  for (const key of ['orgYears', 'orgConsent', 'percent', 'special']) assert.equal(form.defaults()[key], undefined);
  assert.deepEqual(ticks(typical), ['org']); // neither 2 years nor consent
});

test('one organisation: page 1 only', () => {
  assert.equal(textAt(typical, 'orgPercent'), '3,5');
  assert.equal(textAt(typical, 'orgTaxId'), '14399840');
  assert.equal(textAt(typical, 'taxId'), '1800101221144');
  assert.deepEqual(ticks({ ...typical, orgYears: 'one', orgConsent: 'no' }), ['org']);
  assert.deepEqual(ticks({ ...typical, orgYears: 'two', orgConsent: 'yes' }), ['org', 'orgConsent', 'orgTwoYears']);
  assert.equal(textAt({ ...typical, percent: 'less', percentLess: '2' }, 'orgPercent'), '2');
  assert.ok(planMarks(form, typical).every((m) => !/^(annex|org2)/.test(String(m.target))));
  assert.equal(titles(typical), 6);
});

test('two organisations fill in the annex and never exceed 3.5%', () => {
  const data: Data = { ...typical, special: ['split'], org2Name: 'Parohia Exemplu', org2TaxIdInput: '14399840' };
  for (const { value } of field('percentSplit').options!) {
    const shares = ['orgPercent', 'org2Percent'].map((t) => Number(textAt({ ...data, percentSplit: value }, t)!.replace(',', '.')));
    assert.equal(shares[0] + shares[1], 3.5);
  }
  assert.equal(textAt(data, 'orgPercent'), undefined); // the single-organisation answer is dropped
  assert.equal(textAt(data, 'annexTaxId'), '1800101221144');
  assert.equal(textAt(data, 'annexYear'), data.year);
  assert.deepEqual(['annexNumber', 'annexFrom', 'annexTo'].map((t) => textAt(data, t)), ['1', '1', '1']);
  assert.ok(ticks(data).includes('org2'));
});

test('a scholarship alone leaves the organisation section empty', () => {
  const data = { ...typical, special: ['scholarship'], alsoOrg: 'no', scholarshipAmount: '500' };
  assert.deepEqual(ticks(data), ['scholarship']);
  assert.equal(textAt(data, 'orgName'), undefined);
  assert.equal(textAt(data, 'orgPercent'), undefined);
  assert.deepEqual(ticks({ ...data, alsoOrg: 'yes' }), ['org', 'scholarship']);
  assert.equal(form.attachments(data).length, 2);
});

test('county or sector', () => {
  assert.equal(textAt({ home_county: 'Iași', home_city: 'Pașcani', home_sector: '3' }, 'countyOrSector'), 'IAȘI');
  let data: Data = answer(field('home_county'), 'București', {});
  assert.equal(data.home_city, 'București');
  data = { ...data, home_sector: '3' };
  assert.equal(textAt(data, 'countyOrSector'), 'SECTOR 3');
  assert.equal(answer(field('home_county'), 'Iași', data).home_city, '');
});

test("a proxy's tax ID is aligned to the right", () => {
  const data = { special: ['proxy'], proxyTaxIdInput: 'RO14399840' };
  const [mark, ...rest] = planMarks(form, data).filter((m) => m.text === '14399840');
  assert.equal(rest.length, 0);
  assert.ok(typeof mark.target === 'object');
  assert.equal(mark.target.cells, 8);
  assert.ok(Math.abs(mark.target.x + mark.target.w - 572.3) < 0.5);
  assert.equal(textAt({ ...data, proxyTaxIdInput: '1800101221144' }, 'proxyTaxId'), '1800101221144');
  assert.equal(textAt({ special: ['none'], proxyTaxIdInput: '1800101221144' }, 'proxyTaxId'), undefined);
});

test('a mistyped organisation tax ID is pointed out', () => {
  assert.ok(isValidOrgTaxId('RO 14399840'));
  assert.ok(!isValidOrgTaxId('14399841'));
  assert.ok(isVisible(field('orgTaxIdWarning'), { ...typical, orgTaxIdInput: '14399841' }));
  assert.ok(!isVisible(field('orgTaxIdWarning'), typical));
});

import { afterEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { applyAnswer, getOptionsFor, isVisible } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import { compareText } from '@formulare/engine/sorting';
import { getFieldByKey } from '../../test/fields';
import { requireValue } from '@formulare/engine/required';
import { loadForm } from '../../load-form';

const { form, layout } = requireValue(await loadForm('anaf-form-230'), 'the form anaf-form-230');

const findField = (key: string) => getFieldByKey(form, key);
const getTextAt = (data: Data, target: string) => planMarks(form, data).find((m) => m.target === target)?.text;
const getTicks = (data: Data) => planMarks(form, data).filter((m) => m.tick).map((m) => String(m.target)).sort(compareText);
const countShownSteps = (data: Data) => form.steps.filter((s) => !s.show || s.show(data)).length;

const org = { orgName: 'Asociația Exemplu', orgTaxIdInput: 'RO 14399840', orgIban: 'RO49 AAAA 1B31 0075 9384 0000' };
const typical: Data = { ...form.defaults(), special: ['none'], ...org, percent: 'max', cnp: '1800101221144' };

afterEach(() => {
  vi.useRealTimers();
});

test('suggests the year whose deadline has not passed', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const getSuggestedYearOn = (today: Date) => {
    vi.setSystemTime(today);
    return form.defaults().year;
  };
  assert.equal(getSuggestedYearOn(new Date(2026, 0, 10)), '2025');
  assert.equal(getSuggestedYearOn(new Date(2026, 4, 25)), '2025');
  assert.equal(getSuggestedYearOn(new Date(2026, 4, 26)), '2026');
});

test('nothing is declared or chosen before the user answers', () => {
  assert.deepEqual(getTicks(form.defaults()), []);
  for (const key of ['orgYears', 'orgConsent', 'percent', 'special']) assert.equal(form.defaults()[key], undefined);
  assert.deepEqual(getTicks(typical), ['org']); // neither 2 years nor consent
});

test('one organisation: page 1 only', () => {
  assert.equal(getTextAt(typical, 'orgPercent'), '3,5');
  assert.equal(getTextAt(typical, 'orgTaxId'), '14399840');
  assert.equal(getTextAt(typical, 'taxId'), '1800101221144');
  assert.deepEqual(getTicks({ ...typical, orgYears: 'one', orgConsent: 'no' }), ['org']);
  assert.deepEqual(getTicks({ ...typical, orgYears: 'two', orgConsent: 'yes' }), ['org', 'orgConsent', 'orgTwoYears']);
  assert.equal(getTextAt({ ...typical, percent: 'less', percentLess: '2' }, 'orgPercent'), '2');
  assert.ok(planMarks(form, typical).every((m) => !/^(annex|org2)/.test(String(m.target))));
  assert.equal(countShownSteps(typical), 6);
});

test('two organisations fill in the annex and never exceed 3.5%', () => {
  const data: Data = { ...typical, special: ['split'], org2Name: 'Parohia Exemplu', org2TaxIdInput: '14399840' };
  const splitOptions = findField('percentSplit').options;
  assert.ok(splitOptions);
  for (const { value } of splitOptions) {
    const getShare = (target: string) => {
      const percentText = getTextAt({ ...data, percentSplit: value }, target);
      assert.ok(percentText != null, `Nothing written at ${target}`);
      return Number(percentText.replace(',', '.'));
    };
    assert.equal(getShare('orgPercent') + getShare('org2Percent'), 3.5);
  }
  assert.equal(getTextAt(data, 'orgPercent'), undefined); // the single-organisation answer is dropped
  assert.equal(getTextAt(data, 'annexTaxId'), '1800101221144');
  assert.equal(getTextAt(data, 'annexYear'), data.year);
  assert.deepEqual(['annexNumber', 'annexFrom', 'annexTo'].map((t) => getTextAt(data, t)), ['1', '1', '1']);
  assert.ok(getTicks(data).includes('org2'));
});

test('a scholarship alone leaves the organisation section empty', () => {
  const data = { ...typical, special: ['scholarship'], alsoOrg: 'no', scholarshipAmount: '500' };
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
  const [mark, ...rest] = planMarks(form, data).filter((m) => m.text === '14399840');
  assert.equal(rest.length, 0);
  assert.ok(mark != null);
  // The PDF writer puts text shorter than the boxes of a right-aligned spot in its last boxes.
  assert.equal(mark.target, 'proxyTaxId');
  const proxyBoxes = layout.proxyTaxId;
  assert.ok(proxyBoxes != null && 'align' in proxyBoxes && proxyBoxes.align === 'right');
  assert.ok(Math.abs(proxyBoxes.x + proxyBoxes.w - 572.3) < 0.5);
  assert.equal(getTextAt({ ...data, proxyTaxIdInput: '1800101221144' }, 'proxyTaxId'), '1800101221144');
  assert.equal(getTextAt({ special: ['none'], proxyTaxIdInput: '1800101221144' }, 'proxyTaxId'), undefined);
});

test('the year can be this one or the last one, for as long as the form lists them', () => {
  const thisYear = new Date().getFullYear();
  assert.deepEqual(getOptionsFor(findField('year'), {}).map((option) => option.value), [String(thisYear - 1), String(thisYear)]);
});

test('a mistyped organisation tax ID is pointed out', () => {
  const isWarningShownFor = (orgTaxIdInput: string) => isVisible(findField('orgTaxIdWarning'), { ...typical, orgTaxIdInput });
  assert.ok(!isWarningShownFor('RO 14399840'));
  assert.ok(isWarningShownFor('14399841'));
  assert.ok(!isVisible(findField('orgTaxIdWarning'), typical));
});

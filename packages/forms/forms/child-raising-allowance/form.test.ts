import { test } from 'vitest';
import assert from 'node:assert/strict';
import form from './form';
import { getAllFields, applyAnswer, getErrorFor, isVisible, resolve } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import { validators } from '@formulare/engine/validators';
import { compareText } from '@formulare/engine/sorting';

const findField = (key: string) => getAllFields(form).find((field) => field.key === key)!;
const getTextAt = (data: Data, target: string) => planMarks(form, data).find((mark) => mark.target === target)?.text;

test('validators', () => {
  assert.equal(validators.cnp('1800101221144'), '');
  assert.notEqual(validators.cnp('1800101221145'), '');
  assert.equal(validators.iban('RO49 AAAA 1B31 0075 9384 0000'), '');
  assert.notEqual(validators.iban('RO48AAAA1B31007593840000'), '');
  assert.equal(validators.phone('0722 123 456'), '');
  assert.notEqual(validators.phone('0722'), '');
});

test('dates, addresses and hidden answers reach the PDF correctly', () => {
  const data = { ...form.defaults(), applicant_issuedOn: '2021-03-09', applicantId_street: 'Ștefan cel Mare', partnerId_street: 'nu trebuie să apară', partnerDeclares: 'no' };
  assert.equal(getTextAt(data, 'Text8'), '090321');
  assert.equal(getTextAt(data, 'Text19'), 'ȘTEFAN CEL MARE'); // A4 follows A2
  assert.equal(getTextAt(data, 'Text118'), undefined);
  assert.equal(getTextAt({ ...data, applicant_same: false, applicantHome_street: 'Alta' }, 'Text19'), 'ALTA');
  assert.equal(getTextAt({ ...data, partnerDeclares: 'yes', partner_sameAsApplicant: true }, 'Text126'), 'ȘTEFAN CEL MARE'); // A3 -> A2 -> applicant
});

test('chapter C: empty, copied or filled in', () => {
  const data = { ...form.defaults(), applicant_lastName: 'Popescu', applicantId_street: 'Unu', beneficiary_lastName: 'Ionescu', beneficiaryId_street: 'Doi' };
  assert.equal(getTextAt({ ...data, applyingAs: 'self' }, 'Text29'), undefined);
  const copied = { ...data, applyingAs: 'self', copyToChapterC: true };
  assert.equal(getTextAt(copied, 'Text29'), 'POPESCU');
  assert.equal(getTextAt(copied, 'Text48'), 'UNU');
  assert.ok(planMarks(form, copied).some((mark) => mark.target === 'Check Box8'));
  const proxy = { ...data, applyingAs: 'proxy', copyToChapterC: true };
  assert.equal(getTextAt(proxy, 'Text29'), 'IONESCU');
  assert.equal(getTextAt(proxy, 'Text48'), 'DOI');
});

const addChecksum = (cnpStart: string) => [...'0123456789'].map((digit) => cnpStart + digit).find((cnp) => !validators.cnp(cnp))!;

test('one tap fills the 12 months before the newest child was born', () => {
  const quick = findField('work_ro_12');
  const data = { childCount: '1', work_worked: 'yes', work_where: ['ro'], child1_cnp: addChecksum('524022922001') };
  assert.ok(isVisible(quick, data));
  assert.deepEqual(quick.set!(data), { work_ro_from: '2023-03-01', work_ro_to: '2024-02-28' });
  assert.ok(!isVisible(quick, { ...data, child1_cnp: '' }));
});

test('the "rare situations" checklist answers the No/Yes pairs', () => {
  const getTicks = (data: Data) => planMarks(form, { ...form.defaults(), applyingAs: 'self', ...data }).filter((mark) => mark.tick).map((mark) => String(mark.target).replace('Check Box', ''));
  const pairs = ['3', '4', '29', '30', '89', '90', '91', '92', '93'];
  const keepPairs = (tickedBoxes: string[]) => tickedBoxes.filter((boxNumber) => pairs.includes(boxNumber)).sort(compareText);
  assert.deepEqual(keepPairs(getTicks({})), []); // unanswered: nothing is declared
  assert.ok(!getTicks({ rare: ['none'] }).includes('10')); // chapter C stays empty
  assert.ok(getTicks({ rare: ['none'], copyToChapterC: true }).includes('10'));
  assert.deepEqual(keepPairs(getTicks({ rare: ['none'] })), ['29', '3', '89', '91', '93']);
  assert.deepEqual(keepPairs(getTicks({ rare: ['livesAbroad', 'worksAbroad', 'received', 'personalAssistant', 'article42'] })), ['30', '4', '90', '92']);
});

test('the address abroad goes to the right person', () => {
  const abroad = { rare: ['livesAbroad'], abroadHome_abroadCity: 'Torino', applicant_abroad: 'yes', applicantAway_abroadCity: 'Paris' };
  assert.equal(getTextAt({ applyingAs: 'self', ...abroad }, 'Text17'), 'TORINO');
  assert.equal(getTextAt({ applyingAs: 'self', ...abroad }, 'Text46'), undefined);
  assert.equal(getTextAt({ applyingAs: 'proxy', ...abroad }, 'Text17'), 'PARIS');
  assert.equal(getTextAt({ applyingAs: 'proxy', ...abroad }, 'Text46'), 'TORINO');
});

test('suggestions follow the source until the user changes them', () => {
  let data: Data = { ...form.defaults(), applyingAs: 'self' };
  data = applyAnswer(findField('applicant_lastName'), 'Pop', data);
  data = applyAnswer(findField('applicant_lastName'), 'Popa', data);
  assert.equal(data.child1_lastName, 'Popa');
  data = applyAnswer(findField('child1_lastName'), 'Ionescu', data);
  data = applyAnswer(findField('applicant_lastName'), 'Popescu', data);
  assert.equal(data.child1_lastName, 'Ionescu');
  data = applyAnswer(findField('iban'), 'RO49 BTRL 1B31 0075 9384 0000', data);
  assert.equal(data.bank, 'Banca Transilvania');
});

test('impossible or half-typed dates are caught and never printed', () => {
  assert.notEqual(validators.date('2024-02-30'), '');
  assert.equal(getTextAt({ ...form.defaults(), applicant_issuedOn: '05.03' }, 'Text8'), undefined);
});

test('a period cannot end before it starts', () => {
  const data = { work_worked: 'yes', work_where: ['ro'], work_ro_from: '2024-05-01', work_ro_to: '2024-04-01' };
  assert.match(getErrorFor(findField('work_ro_to'), data), /înaintea/);
  assert.equal(resolve(form, findField('work_eu_from'), { ...data, work_eu_from: '2020-01-01' }), undefined);
});

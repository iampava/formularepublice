import { test } from 'vitest';
import assert from 'node:assert/strict';
import form from './form';
import { allFields, answer, errorFor, isVisible, resolve } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';
import * as v from '@formulare/engine/validators';

const field = (key: string) => allFields(form).find((f) => f.key === key)!;
const textAt = (data: Data, target: string) => planMarks(form, data).find((m) => m.target === target)?.text;

test('validators', () => {
  assert.equal(v.cnp('1800101221144'), '');
  assert.notEqual(v.cnp('1800101221145'), '');
  assert.equal(v.iban('RO49 AAAA 1B31 0075 9384 0000'), '');
  assert.notEqual(v.iban('RO48AAAA1B31007593840000'), '');
  assert.equal(v.phone('0722 123 456'), '');
  assert.notEqual(v.phone('0722'), '');
});

test('dates, addresses and hidden answers reach the PDF correctly', () => {
  const data = { ...form.defaults(), applicant_issuedOn: '2021-03-09', applicantId_street: 'Ștefan cel Mare', partnerId_street: 'nu trebuie să apară', partnerDeclares: 'no' };
  assert.equal(textAt(data, 'Text8'), '090321');
  assert.equal(textAt(data, 'Text19'), 'ȘTEFAN CEL MARE'); // A4 follows A2
  assert.equal(textAt(data, 'Text118'), undefined);
  assert.equal(textAt({ ...data, applicant_same: false, applicantHome_street: 'Alta' }, 'Text19'), 'ALTA');
  assert.equal(textAt({ ...data, partnerDeclares: 'yes', partner_sameAsApplicant: true }, 'Text126'), 'ȘTEFAN CEL MARE'); // A3 -> A2 -> applicant
});

test('chapter C repeats the data of applicants who apply for themselves', () => {
  const data = { ...form.defaults(), applicant_lastName: 'Popescu', applicantId_street: 'Unu', applicant_education: 'Medii', applicant_disability: 'no', rare: ['none'],
    beneficiary_lastName: 'Ionescu', beneficiaryId_street: 'Doi' };
  const own = { ...data, applyingAs: 'self' };
  assert.equal(textAt(own, 'Text1'), 'POPESCU');
  assert.equal(textAt(own, 'Text29'), 'POPESCU');
  assert.equal(textAt(own, 'Text48'), 'UNU'); // C4 follows A4, which follows A2
  const ticks = planMarks(form, own).filter((m) => m.tick).map((m) => m.target);
  for (const box of [8, 10, 14, 16]) assert.ok(ticks.includes(`Check Box${box}`), `box ${box}`); // citizenship, C3, C6, C7
  const proxy = { ...data, applyingAs: 'proxy' };
  assert.equal(textAt(proxy, 'Text29'), 'IONESCU');
  assert.equal(textAt(proxy, 'Text48'), 'DOI');
});

const withChecksum = (c: string) => [...'0123456789'].map((x) => c + x).find((x) => !v.cnp(x))!;

test('one tap fills the 12 months before the newest child was born', () => {
  const quick = field('work_ro_12');
  const data = { childCount: '1', work_worked: 'yes', work_where: ['ro'], child1_cnp: withChecksum('524022922001') };
  assert.ok(isVisible(quick, data));
  assert.deepEqual(quick.set!(data), { work_ro_from: '2023-03-01', work_ro_to: '2024-02-28' });
  assert.ok(!isVisible(quick, { ...data, child1_cnp: '' }));
});

test('the "rare situations" checklist answers the No/Yes pairs', () => {
  const ticks = (data: Data) => planMarks(form, { ...form.defaults(), applyingAs: 'self', ...data }).filter((m) => m.tick).map((m) => String(m.target).replace('Check Box', ''));
  const pairs = ['3', '4', '29', '30', '89', '90', '91', '92', '93'];
  const only = (t: string[]) => t.filter((x) => pairs.includes(x)).sort();
  assert.deepEqual(only(ticks({})), []); // unanswered: nothing is declared
  assert.deepEqual(only(ticks({ rare: ['none'] })), ['29', '3', '89', '91', '93']);
  assert.deepEqual(only(ticks({ rare: ['livesAbroad', 'worksAbroad', 'received', 'personalAssistant', 'article42'] })), ['30', '4', '90', '92']);
});

test('the address abroad goes to the right person', () => {
  const abroad = { rare: ['livesAbroad'], abroadHome_abroadCity: 'Torino', applicant_abroad: 'yes', applicantAway_abroadCity: 'Paris' };
  assert.equal(textAt({ applyingAs: 'self', ...abroad }, 'Text17'), 'TORINO');
  assert.equal(textAt({ applyingAs: 'self', ...abroad }, 'Text46'), 'TORINO'); // repeated in chapter C
  assert.equal(textAt({ applyingAs: 'proxy', ...abroad }, 'Text17'), 'PARIS');
  assert.equal(textAt({ applyingAs: 'proxy', ...abroad }, 'Text46'), 'TORINO');
});

test('suggestions follow the source until the user changes them', () => {
  let data: Data = { ...form.defaults(), applyingAs: 'self' };
  data = answer(field('applicant_lastName'), 'Pop', data);
  data = answer(field('applicant_lastName'), 'Popa', data);
  assert.equal(data.child1_lastName, 'Popa');
  data = answer(field('child1_lastName'), 'Ionescu', data);
  data = answer(field('applicant_lastName'), 'Popescu', data);
  assert.equal(data.child1_lastName, 'Ionescu');
  data = answer(field('iban'), 'RO49 BTRL 1B31 0075 9384 0000', data);
  assert.equal(data.bank, 'Banca Transilvania');
});

test('impossible or half-typed dates are caught and never printed', () => {
  assert.notEqual(v.date('2024-02-30'), '');
  assert.equal(textAt({ ...form.defaults(), applicant_issuedOn: '05.03' }, 'Text8'), undefined);
});

test('a period cannot end before it starts', () => {
  const data = { work_worked: 'yes', work_where: ['ro'], work_ro_from: '2024-05-01', work_ro_to: '2024-04-01' };
  assert.match(errorFor(field('work_ro_to'), data), /înaintea/);
  assert.equal(resolve(form, field('work_eu_from'), { ...data, work_eu_from: '2020-01-01' }), undefined);
});

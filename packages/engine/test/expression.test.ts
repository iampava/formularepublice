import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { evaluateExpression, findVariableReads, type ExpressionResult } from '../src/expression';
import { expressionSchema, type Expression } from '../src/form-spec';

/** Works out an expression against a fixed set of answers. */
function evaluateWithAnswers(
  /** The expression. */
  expression: Expression,
  /** The answers `var` reads. */
  answers: Record<string, ExpressionResult> = {},
): ExpressionResult {
  return evaluateExpression(expression, { kind: 'answers', readAnswer: (answerKey) => answers[answerKey] ?? null });
}

describe('evaluateExpression', () => {
  test('compares strictly, so text is never equal to a number', () => {
    assert.equal(evaluateWithAnswers({ '===': [{ var: ['tenure'] }, 'other'] }, { tenure: 'other' }), true);
    assert.equal(evaluateWithAnswers({ '===': ['1', 1] }), false);
  });

  test('and / or give the deciding value, as in JSON Logic', () => {
    assert.equal(evaluateWithAnswers({ or: [{ var: ['name'] }, 'cerere'] }), 'cerere');
    assert.equal(evaluateWithAnswers({ or: [{ var: ['name'] }, 'cerere'] }, { name: 'Ana' }), 'Ana');
    assert.equal(evaluateWithAnswers({ and: [true, 0, 'never'] }), 0);
  });

  test('counts an empty list as false', () => {
    assert.equal(evaluateWithAnswers({ '!!': [{ var: ['benefits'] }] }, { benefits: [] }), false);
    assert.equal(evaluateWithAnswers({ '!!': [{ var: ['benefits'] }] }, { benefits: ['heating'] }), true);
  });

  test('if picks the first branch whose condition holds', () => {
    const size: Expression = { if: [{ '>': [{ var: ['count'] }, 4] }, 'many', { '>': [{ var: ['count'] }, 0] }, 'some', 'none'] };
    assert.equal(evaluateWithAnswers(size, { count: '7' }), 'many');
    assert.equal(evaluateWithAnswers(size, { count: '2' }), 'some');
    assert.equal(evaluateWithAnswers(size, { count: '0' }), 'none');
  });

  test('compares typed numbers as numbers and ISO dates as text', () => {
    assert.equal(evaluateWithAnswers({ '>=': [{ var: ['children'] }, 3] }, { children: '3' }), true);
    assert.equal(evaluateWithAnswers({ '<': ['2026-01-31', '2026-02-01'] }), true);
    assert.equal(evaluateWithAnswers({ '<': [null, 1] }), false);
  });

  test('arithmetic gives null when a part is missing, instead of a wrong total', () => {
    assert.equal(evaluateWithAnswers({ '+': [{ var: ['a'] }, { var: ['b'] }] }, { a: '2', b: '3' }), 5);
    assert.equal(evaluateWithAnswers({ '+': [{ var: ['a'] }, { var: ['b'] }] }, { a: '2' }), null);
  });

  test('sum adds up typed amounts, counts empty ones as 0, and gives null when one cannot be read', () => {
    const familyIncome: Expression = { sum: [{ var: ['applicantIncome'] }, { var: ['partnerIncome'] }, { var: ['otherIncome'] }] };
    assert.equal(evaluateWithAnswers(familyIncome, { applicantIncome: '2.500,50 lei', partnerIncome: '1200' }), 3700.5);
    assert.equal(evaluateWithAnswers(familyIncome, { applicantIncome: '2500', partnerIncome: 'mult' }), null);
    assert.equal(evaluateWithAnswers(familyIncome), 0);
  });

  test('in finds an item in a list written out, in an answer with several values, or in text', () => {
    assert.equal(evaluateWithAnswers({ in: [{ var: ['docType'] }, ['CI', 'BI']] }, { docType: 'BI' }), true);
    assert.equal(evaluateWithAnswers({ in: ['vmi', { var: ['benefits'] }] }, { benefits: ['heating', 'vmi'] }), true);
    assert.equal(evaluateWithAnswers({ in: ['Spring', 'Springfield'] }), true);
    assert.equal(evaluateWithAnswers({ in: [{ var: ['unanswered'] }, 'Springfield'] }), false);
  });

  test('list operations read the current item', () => {
    const assets: Expression = { some: [{ var: ['assets'] }, { '!==': [{ var: [''] }, 'none'] }] };
    assert.equal(evaluateWithAnswers(assets, { assets: ['none'] }), false);
    assert.equal(evaluateWithAnswers(assets, { assets: ['land'] }), true);
    assert.equal(evaluateWithAnswers({ none: [[1, 2, 3], { '>': [{ var: [''] }, 2] }] }), false);
    assert.equal(evaluateWithAnswers({ all: [[], true] }), false);
  });

  test('join leaves out the parts that are not filled in', () => {
    const fullName: Expression = { join: [[{ var: ['lastName'] }, { var: ['firstName'] }], ' '] };
    assert.equal(evaluateWithAnswers(fullName, { lastName: 'Pop', firstName: ' Ana ' }), 'Pop Ana');
    assert.equal(evaluateWithAnswers(fullName, { lastName: 'Pop' }), 'Pop');
    assert.equal(evaluateWithAnswers(fullName), null);
  });

  test('formatDate writes a date for the paper, and nothing while it is half-typed', () => {
    const answers = { signedOn: '2026-03-05' };
    assert.equal(evaluateWithAnswers({ formatDate: [{ var: ['signedOn'] }, 'DDMMYYYY'] }, answers), '05032026');
    assert.equal(evaluateWithAnswers({ formatDate: [{ var: ['signedOn'] }, 'DDMMYY'] }, answers), '050326');
    assert.equal(evaluateWithAnswers({ formatDate: [{ var: ['signedOn'] }, 'DD.MM.YYYY'] }, answers), '05.03.2026');
    assert.equal(evaluateWithAnswers({ formatDate: [{ var: ['signedOn'] }, 'monthName'] }, answers), 'martie');
    assert.equal(evaluateWithAnswers({ formatDate: [{ var: ['signedOn'] }, 'day'] }, { signedOn: '2026-03' }), null);
  });

  test('addDays crosses months and years', () => {
    assert.equal(evaluateWithAnswers({ addDays: ['2024-03-01', -1] }), '2024-02-29');
    assert.equal(evaluateWithAnswers({ addDays: ['2026-12-31', 1] }), '2027-01-01');
    assert.equal(evaluateWithAnswers({ addDays: ['2026-1', 1] }), null);
    assert.equal(evaluateWithAnswers({ addDays: ['2026-12-31', { var: ['days'] }] }), null);
    assert.equal(evaluateWithAnswers({ addDays: ['2026-12-31', 1.9] }), '2027-01-01');
    // Out of the years a date can have: nothing, instead of a crash.
    assert.equal(evaluateWithAnswers({ addDays: ['2026-12-31', 1e9] }), null);
    assert.equal(evaluateWithAnswers({ addMonths: ['2026-12-31', 1e9] }), null);
  });

  test('addMonths keeps the day, or the last day of a shorter month', () => {
    assert.equal(evaluateWithAnswers({ addMonths: ['2026-01-15', -1] }), '2025-12-15');
    assert.equal(evaluateWithAnswers({ addMonths: ['2026-03-31', -1] }), '2026-02-28');
  });

  test('our own operations for amounts, IBANs and underlines', () => {
    assert.equal(evaluateWithAnswers({ round: [{ parseAmount: [{ var: ['income'] }] }] }, { income: '2.500,60 lei' }), 2501);
    assert.equal(evaluateWithAnswers({ parseAmount: ['lots'] }), null);
    assert.equal(evaluateWithAnswers({ repeat: ['—', { ceil: [2.1] }] }), '———');
    assert.equal(evaluateWithAnswers({ count: [{ var: ['members'] }] }, { members: ['partner', 'children'] }), 2);
  });

  test('match tests typed text against a pattern, letters in either case', () => {
    const isInBucharest: Expression = { match: [{ var: ['city'] }, '^\\s*bucure'] };
    assert.equal(evaluateWithAnswers(isInBucharest, { city: ' BUCUREȘTI' }), true);
    assert.equal(evaluateWithAnswers(isInBucharest, { city: 'Iași' }), false);
    assert.equal(evaluateWithAnswers(isInBucharest), false);
    assert.equal(evaluateWithAnswers({ match: [{ var: ['county'] }, '^bucure[sșş]ti$'] }, { county: 'Bucureşti' }), true);
  });

  test('a pattern that is not a regular expression is refused when the form is loaded', () => {
    assert.equal(expressionSchema.safeParse({ match: ['text', '^(bucure'] }).success, false);
  });

  test('/ divides, and formatNumber writes every decimal with a comma, as a mass in tonnes', () => {
    const tonnes: Expression = { formatNumber: [{ '/': [{ parseAmount: [{ var: ['mass'] }] }, 1000] }] };
    assert.equal(evaluateWithAnswers(tonnes, { mass: '750' }), '0,75');
    assert.equal(evaluateWithAnswers(tonnes, { mass: '1.234' }), '1,234');
    assert.equal(evaluateWithAnswers(tonnes), null);
    assert.equal(evaluateWithAnswers({ '/': [1, 0] }), null);
    assert.equal(evaluateWithAnswers({ formatNumber: [{ '/': [1, 3] }] }), '0,333333');
    assert.equal(evaluateWithAnswers({ formatNumber: [{ '+': [0.1, 0.2] }] }), '0,3');
    assert.equal(evaluateWithAnswers({ formatNumber: [1e21] }), '1000000000000000000000');
  });

  test('amountInWords and amountInFigures write a typed price as a contract wants it', () => {
    assert.equal(evaluateWithAnswers({ amountInWords: [{ var: ['price'] }] }, { price: '12.500' }), 'douăsprezece mii cinci sute de lei');
    assert.equal(evaluateWithAnswers({ amountInFigures: [{ var: ['price'] }] }, { price: '12500,5' }), '12.500,50');
    assert.equal(evaluateWithAnswers({ amountInWords: [{ var: ['price'] }] }), null);
    assert.equal(evaluateWithAnswers({ bankFromIban: ['RO57BTRL0640601234567800'] }), 'Banca Transilvania');
    assert.equal(evaluateWithAnswers({ bankFromIban: ['RO00XXXX0000000000000000'] }), '');
  });

  test('replace replaces every match, and isCompanyTaxId checks the check digit', () => {
    const bareTaxId: Expression = { replace: [{ var: ['taxId'] }, '^\\s*RO|\\s', ''] };
    assert.equal(evaluateWithAnswers(bareTaxId, { taxId: ' ro 1439 9840' }), '14399840');
    assert.equal(evaluateWithAnswers(bareTaxId, { taxId: '1RO2' }), '1RO2');
    assert.equal(evaluateWithAnswers(bareTaxId), '');
    assert.equal(evaluateWithAnswers({ isCompanyTaxId: ['RO 14399840'] }), true);
    assert.equal(evaluateWithAnswers({ isCompanyTaxId: ['14399841'] }), false);
    assert.equal(evaluateWithAnswers({ isCompanyTaxId: [null] }), false);
  });

  test('formatAmount writes an amount as papers do, and birthDateFromCnp reads the date of birth', () => {
    assert.equal(evaluateWithAnswers({ cat: [{ formatAmount: [{ parseAmount: [{ var: ['salary'] }] }] }, ' lei'] }, { salary: '2.500,5' }), '2500,50 lei');
    assert.equal(evaluateWithAnswers({ formatAmount: [3] }), '3');
    assert.equal(evaluateWithAnswers({ birthDateFromCnp: ['5011215123456'] }), '2001-12-15');
    assert.equal(evaluateWithAnswers({ birthDateFromCnp: ['1800101221144'] }), '1980-01-01');
    assert.equal(evaluateWithAnswers({ birthDateFromCnp: ['1800101221145'] }), null);
    assert.equal(evaluateWithAnswers({ birthDateFromCnp: [null] }), null);
  });

  test('length counts the characters of an answer, without the spaces around it', () => {
    assert.equal(evaluateWithAnswers({ length: [{ var: ['vin'] }] }, { vin: ' UU1234 ' }), 6);
    assert.equal(evaluateWithAnswers({ length: [{ var: ['vin'] }] }), 0);
  });

  test('fillLines splits text over printed lines, letting them grow a little rather than drop a word', () => {
    const reasonLines: Expression = { fillLines: [{ var: ['reason'] }, [12, 12]] };
    assert.deepEqual(evaluateWithAnswers(reasonLines, { reason: 'taxa plătită de două ori' }), ['taxa plătită', 'de două ori']);
    assert.deepEqual(evaluateWithAnswers(reasonLines), ['', '']);
  });

  test('at picks one item, from the end when negative, and null when there is none', () => {
    assert.equal(evaluateWithAnswers({ at: [{ var: ['papers'] }, 1] }, { papers: ['contract', 'talon'] }), 'talon');
    assert.equal(evaluateWithAnswers({ at: [{ var: ['papers'] }, -1] }, { papers: ['contract', 'talon'] }), 'talon');
    assert.equal(evaluateWithAnswers({ at: [{ var: ['papers'] }, 2] }, { papers: ['contract', 'talon'] }), null);
    assert.equal(evaluateWithAnswers({ at: [['a'], 0.5] }), null);
  });

  test('filter keeps the items that pass the test', () => {
    const chosenPapers: Expression = { filter: [[{ if: [{ var: ['hasId'] }, 'Buletinul', null] }, 'Talonul'], { filled: [{ var: [''] }] }] };
    assert.deepEqual(evaluateWithAnswers(chosenPapers), ['Talonul']);
    assert.deepEqual(evaluateWithAnswers(chosenPapers, { hasId: true }), ['Buletinul', 'Talonul']);
  });

  test('reading an answer inside a list operation is an error', () => {
    assert.throws(() => evaluateWithAnswers({ some: [[1], { var: ['tenure'] }] }), /only the current item/);
  });
});

describe('findVariableReads', () => {
  test('finds reads in every branch, including the ones the answers would skip', () => {
    const expression: Expression = { if: [{ var: ['a'] }, { var: ['b'] }, { formatDate: [{ var: ['c'] }, 'day'] }] };
    assert.deepEqual(findVariableReads(expression), { answerKeys: ['a', 'b', 'c'], problems: [] });
  });

  test('reads the list of a list operation as answers, and its item logic as the item', () => {
    const expression: Expression = { some: [{ var: ['assets'] }, { '!==': [{ var: [''] }, 'none'] }] };
    assert.deepEqual(findVariableReads(expression), { answerKeys: ['assets'], problems: [] });
  });

  test('reads the text of match and fillLines, and the list and index of at', () => {
    assert.deepEqual(findVariableReads({ match: [{ var: ['city'] }, '^x'] }).answerKeys, ['city']);
    assert.deepEqual(findVariableReads({ at: [{ fillLines: [{ var: ['reason'] }, [10]] }, { var: ['line'] }] }).answerKeys, ['reason', 'line']);
    assert.deepEqual(findVariableReads({ filter: [{ var: ['papers'] }, { var: ['other'] }] }).problems.length, 1);
  });

  test('reports a read of an answer inside a list operation', () => {
    const { problems } = findVariableReads({ some: [{ var: ['assets'] }, { var: ['tenure'] }] });
    assert.equal(problems.length, 1);
  });
});

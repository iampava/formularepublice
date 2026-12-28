// Works out the value of an expression of the form spec, following JSON Logic (https://jsonlogic.com/operations.html)
// except where `expressionSchema` lists a difference.
import { spellAmount, writeAmountInFigures } from './amount-words';
import { formatAmount, parseAmount } from './amounts';
import { getBankFromIban } from './banks';
import { getToday } from './dates';
import { createMatchPattern, type Expression } from './form-spec';
import { fillLines } from './text';
import { getBirthDateFromCnp, isCompanyTaxId, validateDate } from './validators';

/** What an expression gives. */
export type ExpressionResult = string | number | boolean | null | ExpressionResult[];

/** What `var` reads, which depends on where the expression is. */
export type ExpressionScope =
  /** Anywhere but inside a list operation: answers and calculations, by their key. */
  | { kind: 'answers'; readAnswer: (answerKey: string) => ExpressionResult }
  /** Inside `all`, `some`, `none` and `filter`: only the current item, as `{ "var": [""] }`. */
  | { kind: 'item'; item: ExpressionResult };

/** One operand of an operation that takes a list: the list written out, or an expression that gives one. */
type ListOperand = Expression | Expression[];

/**
 * The regular expressions of `match` and `replace`, by operation and pattern, so each is built once.
 * They keep no state between uses: `test` is only run on those without the `g` flag, and `replace` starts again from the beginning.
 */
const compiledPatternsByOperationAndText = new Map<string, RegExp>();

/** How `formatNumber` writes a number: a decimal comma, up to 6 decimals, no exponent and no thousands mark. */
const DECIMAL_NUMBER_FORMAT = new Intl.NumberFormat('ro-RO', { useGrouping: false, maximumFractionDigits: 6 });

const MONTH_NAMES = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];

/** Works out what an expression gives. Throws when `var` reads something its scope does not have, which loading a form checks beforehand. */
export function evaluateExpression(
  /** The expression. */
  expression: Expression,
  /** What `var` reads. */
  scope: ExpressionScope,
): ExpressionResult {
  if (expression === null || typeof expression !== 'object') return expression;
  const evaluate = (operand: Expression) => evaluateExpression(operand, scope);
  const evaluateList = (operand: ListOperand) => evaluateListOperand(operand, scope);
  const evaluateNumbers = (operands: Expression[]) => operands.map((operand) => convertToNumber(evaluate(operand)));
  /** Whether an item passes a test that reads it as `{ "var": [""] }`. */
  const passesTest = (test: Expression) => (item: ExpressionResult) => isTruthy(evaluateExpression(test, { kind: 'item', item }));
  const applyToNumber = (operand: Expression, roundNumber: (value: number) => number) => {
    const value = convertToNumber(evaluate(operand));
    return value == null ? null : roundNumber(value);
  };

  if ('var' in expression) {
    const [answerKey] = expression.var;
    return readVariable(answerKey, scope);
  }
  if ('===' in expression) {
    const [left, right] = expression['==='];
    return evaluate(left) === evaluate(right);
  }
  if ('!==' in expression) {
    const [left, right] = expression['!=='];
    return evaluate(left) !== evaluate(right);
  }
  if ('!' in expression) {
    const [operand] = expression['!'];
    return !isTruthy(evaluate(operand));
  }
  if ('!!' in expression) {
    const [operand] = expression['!!'];
    return isTruthy(evaluate(operand));
  }
  if ('and' in expression) {
    let result: ExpressionResult = true;
    for (const operand of expression.and) {
      result = evaluate(operand);
      if (!isTruthy(result)) return result;
    }
    return result;
  }
  if ('or' in expression) {
    let result: ExpressionResult = false;
    for (const operand of expression.or) {
      result = evaluate(operand);
      if (isTruthy(result)) return result;
    }
    return result;
  }
  if ('if' in expression) return evaluateIf(expression.if, scope);
  if ('<' in expression) return compareOperands(expression['<'], scope, (order) => order < 0);
  if ('<=' in expression) return compareOperands(expression['<='], scope, (order) => order <= 0);
  if ('>' in expression) return compareOperands(expression['>'], scope, (order) => order > 0);
  if ('>=' in expression) return compareOperands(expression['>='], scope, (order) => order >= 0);
  if ('+' in expression) return combineNumbers(evaluateNumbers(expression['+']), (numbers) => numbers.reduce((sum, value) => sum + value, 0));
  if ('-' in expression) {
    const [left, right] = evaluateNumbers(expression['-']);
    return left == null || right == null ? null : keepFiniteNumber(left - right);
  }
  if ('/' in expression) {
    const [left, right] = evaluateNumbers(expression['/']);
    return left == null || right == null ? null : keepFiniteNumber(left / right);
  }
  if ('cat' in expression) return expression.cat.map((operand) => convertToText(evaluate(operand))).join('');
  if ('length' in expression) {
    const [textOperand] = expression.length;
    return convertToText(evaluate(textOperand)).trim().length;
  }
  if ('match' in expression) {
    const [textOperand, pattern] = expression.match;
    return getMatchPattern(pattern, 'match').test(convertToText(evaluate(textOperand)));
  }
  if ('replace' in expression) {
    const [textOperand, pattern, replacementOperand] = expression.replace;
    const replacementText = convertToText(evaluate(replacementOperand));
    // A function, so that "$" in the replacement is written as it is.
    return convertToText(evaluate(textOperand)).replace(getMatchPattern(pattern, 'replace'), () => replacementText);
  }
  if ('fillLines' in expression) {
    const [textOperand, lineLengths] = expression.fillLines;
    return fillLines(convertToText(evaluate(textOperand)), lineLengths);
  }
  if ('in' in expression) {
    const [needleOperand, haystackOperand] = expression.in;
    const needle = evaluate(needleOperand);
    if (Array.isArray(haystackOperand)) return haystackOperand.some((itemOperand) => evaluate(itemOperand) === needle);
    const haystack = evaluate(haystackOperand);
    if (Array.isArray(haystack)) return haystack.includes(needle);
    // An unanswered needle is in no text, even though every text contains "".
    return typeof haystack === 'string' && isFilled(needle) && haystack.includes(convertToText(needle));
  }
  if ('all' in expression) {
    const [listOperand, test] = expression.all;
    const list = evaluateList(listOperand);
    // JSON Logic: `all` of an empty list is false.
    return list.length > 0 && list.every(passesTest(test));
  }
  if ('some' in expression) {
    const [listOperand, test] = expression.some;
    return evaluateList(listOperand).some(passesTest(test));
  }
  if ('none' in expression) {
    const [listOperand, test] = expression.none;
    return !evaluateList(listOperand).some(passesTest(test));
  }
  if ('filter' in expression) {
    const [listOperand, test] = expression.filter;
    return evaluateList(listOperand).filter(passesTest(test));
  }
  if ('filled' in expression) {
    const [operand] = expression.filled;
    return isFilled(evaluate(operand));
  }
  if ('sum' in expression) return sumAmounts(expression.sum.map(evaluate));
  if ('count' in expression) {
    const [listOperand] = expression.count;
    return evaluateList(listOperand).length;
  }
  if ('at' in expression) {
    const [listOperand, indexOperand] = expression.at;
    const index = convertToNumber(evaluate(indexOperand));
    return index == null || !Number.isInteger(index) ? null : evaluateList(listOperand).at(index) ?? null;
  }
  if ('join' in expression) {
    const [listOperand, separatorOperand] = expression.join;
    const joinedText = evaluateList(listOperand).filter(isFilled).map((part) => convertToText(part).trim()).join(convertToText(evaluate(separatorOperand)));
    return joinedText === '' ? null : joinedText;
  }
  if ('today' in expression) return getToday();
  if ('addMonths' in expression) {
    const [dateOperand, monthsOperand] = expression.addMonths;
    return addMonthsToDate(evaluate(dateOperand), convertToNumber(evaluate(monthsOperand)));
  }
  if ('addDays' in expression) {
    const [dateOperand, daysOperand] = expression.addDays;
    return addDaysToDate(evaluate(dateOperand), convertToNumber(evaluate(daysOperand)));
  }
  if ('formatDate' in expression) {
    const [dateOperand, dateFormat] = expression.formatDate;
    const isoDate = evaluate(dateOperand);
    if (typeof isoDate !== 'string' || validateDate(isoDate) !== '') return null;
    const [year, month, day] = isoDate.split('-');
    if (year == null || month == null || day == null) return null;
    switch (dateFormat) {
      case 'DDMMYYYY': return `${day}${month}${year}`;
      case 'DDMMYY': return `${day}${month}${year.slice(2)}`;
      case 'DD.MM.YYYY': return `${day}.${month}.${year}`;
      case 'day': return day;
      case 'month': return month;
      case 'year': return year;
      case 'yearShort': return year.slice(2);
      case 'monthName': return MONTH_NAMES.at(Number(month) - 1) ?? null;
      default: {
        const unhandledFormat = dateFormat satisfies never;
        throw new Error(`Unhandled date format: ${String(unhandledFormat)}`);
      }
    }
  }
  if ('parseAmount' in expression) {
    const [operand] = expression.parseAmount;
    return parseAmount(evaluate(operand));
  }
  if ('formatAmount' in expression) {
    const [operand] = expression.formatAmount;
    const value = convertToNumber(evaluate(operand));
    return value == null ? null : formatAmount(value);
  }
  if ('formatNumber' in expression) {
    const [operand] = expression.formatNumber;
    const value = convertToNumber(evaluate(operand));
    return value == null ? null : DECIMAL_NUMBER_FORMAT.format(value);
  }
  if ('amountInWords' in expression) {
    const [operand] = expression.amountInWords;
    return spellAmount(evaluate(operand));
  }
  if ('amountInFigures' in expression) {
    const [operand] = expression.amountInFigures;
    return writeAmountInFigures(evaluate(operand));
  }
  if ('round' in expression) {
    const [operand] = expression.round;
    return applyToNumber(operand, Math.round);
  }
  if ('ceil' in expression) {
    const [operand] = expression.ceil;
    return applyToNumber(operand, Math.ceil);
  }
  if ('repeat' in expression) {
    const [textOperand, timesOperand] = expression.repeat;
    const times = convertToNumber(evaluate(timesOperand));
    return times == null || times < 0 ? null : convertToText(evaluate(textOperand)).repeat(Math.floor(times));
  }
  if ('isCompanyTaxId' in expression) {
    const [taxIdOperand] = expression.isCompanyTaxId;
    return isCompanyTaxId(convertToText(evaluate(taxIdOperand)));
  }
  if ('birthDateFromCnp' in expression) {
    const [cnpOperand] = expression.birthDateFromCnp;
    return getBirthDateFromCnp(convertToText(evaluate(cnpOperand)));
  }
  if ('bankFromIban' in expression) {
    const [ibanOperand] = expression.bankFromIban;
    return getBankFromIban(convertToText(evaluate(ibanOperand))) ?? '';
  }
  const unhandledExpression = expression satisfies never;
  throw new Error(`Unhandled operation: ${JSON.stringify(unhandledExpression)}`);
}

/** Whether JSON Logic counts a result as true: everything but `false`, `null`, `0`, `""` and an empty list. */
export function isTruthy(
  /** What an expression gave. */
  result: ExpressionResult,
): boolean {
  if (Array.isArray(result)) return result.length > 0;
  return Boolean(result);
}

/** A result as text, for what is shown or written: nothing for `null`, items joined by ", " for a list. */
export function convertToText(
  /** What an expression gave. */
  result: ExpressionResult,
): string {
  if (result == null) return '';
  if (Array.isArray(result)) return result.map(convertToText).join(', ');
  return String(result);
}

/** Whether a result holds something: text that is not only spaces, a list with items, a number, or `true`. */
export function isFilled(
  /** What an expression gave. */
  result: ExpressionResult,
): boolean {
  if (result == null || result === false) return false;
  if (typeof result === 'string') return result.trim() !== '';
  if (Array.isArray(result)) return result.length > 0;
  return true;
}

/** What an expression reads with `var`, found without working it out, so a form can be checked when it is loaded. */
export interface VariableReads {
  /** The keys of answers and calculations it reads. */
  answerKeys: string[];
  /** Reads that can never work, like an answer read inside a list operation, where only the item can be. */
  problems: string[];
}

/** Lists what an expression reads with `var`, in every branch, including the ones a given set of answers would skip. */
export function findVariableReads(
  /** The expression. */
  expression: Expression,
): VariableReads {
  const variableReads: VariableReads = { answerKeys: [], problems: [] };
  collectVariableReads(expression, 'answers', variableReads);
  return variableReads;
}

/** Adds what an expression reads to `variableReads`, knowing which scope it is in. */
function collectVariableReads(
  /** The expression, or a list operand written out. */
  node: ListOperand,
  /** Where it is: what `var` can read there. */
  scopeKind: ExpressionScope['kind'],
  /** Where to add what is found. */
  variableReads: VariableReads,
): void {
  if (Array.isArray(node)) {
    for (const child of node) collectVariableReads(child, scopeKind, variableReads);
    return;
  }
  if (node === null || typeof node !== 'object') return;
  if ('var' in node) {
    const [answerKey] = node.var;
    if (scopeKind === 'answers') variableReads.answerKeys.push(answerKey);
    else if (scopeKind === 'item' && answerKey !== '') variableReads.problems.push(`Inside a list operation, only the current item can be read, as { "var": [""] }, not "${answerKey}"`);
    return;
  }
  for (const operand of listOperands(node, scopeKind)) collectVariableReads(operand.node, operand.scopeKind, variableReads);
}

/** The operands of an operation, each with the scope it is worked out in. */
function listOperands(
  /** The operation. */
  operation: Exclude<Expression, string | number | boolean | null | { var: [string] }>,
  /** The scope the operation itself is in. */
  scopeKind: ExpressionScope['kind'],
): { node: ListOperand; scopeKind: ExpressionScope['kind'] }[] {
  const inSameScope = (operands: ListOperand[]) => operands.map((node) => ({ node, scopeKind }));
  const inItemScope = ([listOperand, itemLogic]: [ListOperand, Expression]) => [{ node: listOperand, scopeKind }, { node: itemLogic, scopeKind: 'item' as const }];
  if ('===' in operation) return inSameScope(operation['===']);
  if ('!==' in operation) return inSameScope(operation['!==']);
  if ('!' in operation) return inSameScope(operation['!']);
  if ('!!' in operation) return inSameScope(operation['!!']);
  if ('and' in operation) return inSameScope(operation.and);
  if ('or' in operation) return inSameScope(operation.or);
  if ('if' in operation) return inSameScope(operation.if);
  if ('<' in operation) return inSameScope(operation['<']);
  if ('<=' in operation) return inSameScope(operation['<=']);
  if ('>' in operation) return inSameScope(operation['>']);
  if ('>=' in operation) return inSameScope(operation['>=']);
  if ('+' in operation) return inSameScope(operation['+']);
  if ('-' in operation) return inSameScope(operation['-']);
  if ('/' in operation) return inSameScope(operation['/']);
  if ('cat' in operation) return inSameScope(operation.cat);
  if ('length' in operation) return inSameScope(operation.length);
  if ('match' in operation) {
    const [textOperand] = operation.match;
    return inSameScope([textOperand]);
  }
  if ('replace' in operation) {
    const [textOperand, , replacementOperand] = operation.replace;
    return inSameScope([textOperand, replacementOperand]);
  }
  if ('fillLines' in operation) {
    const [textOperand] = operation.fillLines;
    return inSameScope([textOperand]);
  }
  if ('in' in operation) return inSameScope(operation.in);
  if ('all' in operation) return inItemScope(operation.all);
  if ('some' in operation) return inItemScope(operation.some);
  if ('none' in operation) return inItemScope(operation.none);
  if ('filter' in operation) return inItemScope(operation.filter);
  if ('filled' in operation) return inSameScope(operation.filled);
  if ('sum' in operation) return inSameScope(operation.sum);
  if ('count' in operation) return inSameScope(operation.count);
  if ('at' in operation) return inSameScope(operation.at);
  if ('join' in operation) return inSameScope(operation.join);
  if ('today' in operation) return [];
  if ('addMonths' in operation) return inSameScope(operation.addMonths);
  if ('addDays' in operation) return inSameScope(operation.addDays);
  if ('formatDate' in operation) {
    const [dateOperand] = operation.formatDate;
    return inSameScope([dateOperand]);
  }
  if ('parseAmount' in operation) return inSameScope(operation.parseAmount);
  if ('formatAmount' in operation) return inSameScope(operation.formatAmount);
  if ('formatNumber' in operation) return inSameScope(operation.formatNumber);
  if ('amountInWords' in operation) return inSameScope(operation.amountInWords);
  if ('amountInFigures' in operation) return inSameScope(operation.amountInFigures);
  if ('round' in operation) return inSameScope(operation.round);
  if ('ceil' in operation) return inSameScope(operation.ceil);
  if ('repeat' in operation) return inSameScope(operation.repeat);
  if ('isCompanyTaxId' in operation) return inSameScope(operation.isCompanyTaxId);
  if ('birthDateFromCnp' in operation) return inSameScope(operation.birthDateFromCnp);
  if ('bankFromIban' in operation) return inSameScope(operation.bankFromIban);
  const unhandledOperation = operation satisfies never;
  throw new Error(`Unhandled operation: ${JSON.stringify(unhandledOperation)}`);
}

/** The value `var` reads, from what the scope holds. */
function readVariable(
  /** The key in `{ "var": [key] }`. */
  answerKey: string,
  /** Where the expression is. */
  scope: ExpressionScope,
): ExpressionResult {
  switch (scope.kind) {
    case 'answers': return scope.readAnswer(answerKey);
    case 'item': {
      if (answerKey !== '') throw new Error(`Inside a list operation, only the current item can be read, not "${answerKey}"`);
      return scope.item;
    }
    default: {
      const unhandledScope = scope satisfies never;
      throw new Error(`Unhandled scope: ${JSON.stringify(unhandledScope)}`);
    }
  }
}

/** `if`: the value after the first condition that holds, else the last value when there is an odd one out, else `null`. */
function evaluateIf(
  /** [condition, then, condition, then, …, otherwise]. */
  operands: Expression[],
  /** What `var` reads. */
  scope: ExpressionScope,
): ExpressionResult {
  const [condition, then, ...rest] = operands;
  if (condition === undefined) return null;
  if (then === undefined) return evaluateExpression(condition, scope);
  return isTruthy(evaluateExpression(condition, scope)) ? evaluateExpression(then, scope) : evaluateIf(rest, scope);
}

/** The items of a list operand. Something that is not a list counts as an empty list. */
function evaluateListOperand(
  /** The list written out, or an expression that gives one. */
  listOperand: ListOperand,
  /** What `var` reads. */
  scope: ExpressionScope,
): ExpressionResult[] {
  if (Array.isArray(listOperand)) return listOperand.map((itemOperand) => evaluateExpression(itemOperand, scope));
  const result = evaluateExpression(listOperand, scope);
  return Array.isArray(result) ? result : [];
}

/** Works out both operands of a comparison and compares them. */
function compareOperands(
  /** The left and right side. */
  [leftOperand, rightOperand]: [Expression, Expression],
  /** What `var` reads. */
  scope: ExpressionScope,
  /** Whether the order holds, from a negative number (left first), 0 (same) or a positive one (right first). */
  holdsFor: (order: number) => boolean,
): boolean {
  return isOrdered(evaluateExpression(leftOperand, scope), evaluateExpression(rightOperand, scope), holdsFor);
}

/** Compares two results: as text when both are text, like ISO dates, otherwise as numbers. False when they cannot be compared. */
function isOrdered(
  /** The left side. */
  left: ExpressionResult,
  /** The right side. */
  right: ExpressionResult,
  /** Whether the order holds, from a negative number (left first), 0 (same) or a positive one (right first). */
  holdsFor: (order: number) => boolean,
): boolean {
  if (typeof left === 'string' && typeof right === 'string' && (Number.isNaN(Number(left)) || Number.isNaN(Number(right)))) {
    return holdsFor(left < right ? -1 : left > right ? 1 : 0);
  }
  const leftNumber = convertToNumber(left);
  const rightNumber = convertToNumber(right);
  return leftNumber != null && rightNumber != null && holdsFor(leftNumber - rightNumber);
}

/** A result as a number: typed digits count, empty text and `null` do not. `null` when it is not a number. */
function convertToNumber(
  /** What an expression gave. */
  result: ExpressionResult,
): number | null {
  if (typeof result === 'number') return keepFiniteNumber(result);
  if (typeof result === 'boolean') return result ? 1 : 0;
  if (typeof result === 'string' && result.trim() !== '') return keepFiniteNumber(Number(result.trim()));
  return null;
}

/** Adds up typed amounts, counting empty ones as 0. `null` when one is filled in but is not an amount, so a wrong total is never printed. */
function sumAmounts(
  /** What the operands gave. */
  results: ExpressionResult[],
): number | null {
  let total = 0;
  for (const result of results) {
    if (!isFilled(result)) continue;
    const amount = typeof result === 'number' ? result : parseAmount(Array.isArray(result) ? null : result);
    if (amount == null) return null;
    total += amount;
  }
  return keepFiniteNumber(total);
}

/** Combines numbers, or gives `null` when one of them is missing, so a total with a missing part gives nothing. */
function combineNumbers(
  /** The numbers, `null` where an operand was not a number. */
  values: (number | null)[],
  /** How to combine them. */
  combine: (numbers: number[]) => number,
): number | null {
  const numbers = values.filter((value) => value != null);
  return numbers.length === values.length ? keepFiniteNumber(combine(numbers)) : null;
}

/** The number, or `null` if it is not one, so a calculation with a missing part gives nothing instead of NaN. */
function keepFiniteNumber(
  /** A number that may be NaN or infinite. */
  value: number | null,
): number | null {
  return value != null && Number.isFinite(value) ? value : null;
}

/** An ISO date a number of months later (or earlier, when negative). The 31st of a shorter month becomes its last day. */
function addMonthsToDate(
  /** The ISO date. */
  isoDate: ExpressionResult,
  /** How many months to add. */
  months: number | null,
): string | null {
  if (typeof isoDate !== 'string' || validateDate(isoDate) !== '' || months == null) return null;
  const [year, month, day] = isoDate.split('-').map(Number);
  if (year == null || month == null || day == null) return null;
  const firstOfMonth = new Date(Date.UTC(year, month - 1 + Math.trunc(months), 1));
  const lastDay = new Date(Date.UTC(firstOfMonth.getUTCFullYear(), firstOfMonth.getUTCMonth() + 1, 0)).getUTCDate();
  firstOfMonth.setUTCDate(Math.min(day, lastDay));
  return convertToIsoDate(firstOfMonth);
}

/** A date as "YYYY-MM-DD", or `null` when it is out of the years a date answer can have, as after adding a huge number of days. */
function convertToIsoDate(
  /** The date, at midnight UTC. */
  date: Date,
): string | null {
  if (Number.isNaN(date.getTime())) return null;
  const isoDate = date.toISOString().slice(0, 10);
  return validateDate(isoDate) === '' ? isoDate : null;
}

/** An ISO date a number of days later (or earlier, when negative). */
function addDaysToDate(
  /** The ISO date. */
  isoDate: ExpressionResult,
  /** How many days to add. */
  days: number | null,
): string | null {
  if (typeof isoDate !== 'string' || validateDate(isoDate) !== '' || days == null) return null;
  const shiftedDate = new Date(`${isoDate}T00:00:00Z`);
  shiftedDate.setUTCDate(shiftedDate.getUTCDate() + Math.trunc(days));
  return convertToIsoDate(shiftedDate);
}

/** The regular expression of a `match` or `replace` pattern, built the first time it is needed. */
function getMatchPattern(
  /** The pattern, as written in the spec. */
  pattern: string,
  /** The operation it is for. */
  operation: 'match' | 'replace',
): RegExp {
  const cacheKey = `${operation}:${pattern}`;
  const cachedPattern = compiledPatternsByOperationAndText.get(cacheKey);
  if (cachedPattern != null) return cachedPattern;
  const matchPattern = createMatchPattern(pattern, operation);
  compiledPatternsByOperationAndText.set(cacheKey, matchPattern);
  return matchPattern;
}

/** The regular expression of a `match` or `replace` pattern, built the first time it is needed. */
function getMatchPattern(
  /** The pattern, as written in the spec. */
  pattern: string,
  /** The operation it is for. */
  operation: 'match' | 'replace',
): RegExp {
  const cacheKey = `${operation}:${pattern}`;
  const cachedPattern = compiledPatternsByOperationAndText.get(cacheKey);
  if (cachedPattern != null) return cachedPattern;
  const matchPattern = createMatchPattern(pattern, operation);
  compiledPatternsByOperationAndText.set(cacheKey, matchPattern);
  return matchPattern;
}

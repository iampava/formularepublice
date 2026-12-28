// Amounts of lei written as contracts want them: in figures with the thousands marked, and in Romanian words.
import { parseAmount } from './amounts';

/** What is counted, which decides how some numbers are said: "doi lei", "două mii", "două milioane". */
type Gender = 'masculine' | 'feminine' | 'neuter';

const UNITS = ['', 'unu', 'doi', 'trei', 'patru', 'cinci', 'șase', 'șapte', 'opt', 'nouă', 'zece', 'unsprezece', 'doisprezece', 'treisprezece',
  'paisprezece', 'cincisprezece', 'șaisprezece', 'șaptesprezece', 'optsprezece', 'nouăsprezece'];
const TENS = ['', '', 'douăzeci', 'treizeci', 'patruzeci', 'cincizeci', 'șaizeci', 'șaptezeci', 'optzeci', 'nouăzeci'];

/** "12500,5" -> "douăsprezece mii cinci sute de lei și cincizeci de bani". Null when it is not an amount below a billion. */
export function spellAmount(
  /** The amount as typed, like "12.500,50". */
  typedAmount: unknown,
): string | null {
  const amountParts = splitAmount(typedAmount);
  if (amountParts == null) return null;
  const [lei, bani] = amountParts;
  return spellCount(lei, 'leu', 'lei') + (bani ? ` și ${spellCount(bani, 'ban', 'bani')}` : '');
}

/** "12500,5" -> "12.500,50". Null when it is not an amount below a billion. */
export function writeAmountInFigures(
  /** The amount as typed, like "12500,5". */
  typedAmount: unknown,
): string | null {
  const amountParts = splitAmount(typedAmount);
  if (amountParts == null) return null;
  const [lei, bani] = amountParts;
  return String(lei).replace(/\B(?=(\d{3})+$)/g, '.') + (bani ? `,${String(bani).padStart(2, '0')}` : '');
}

/** [lei, bani], or null if it is not an amount we can write in words. */
function splitAmount(
  /** The amount as typed. */
  typedAmount: unknown,
): [number, number] | null {
  const amount = parseAmount(typedAmount);
  if (amount == null || amount >= 1e9) return null;
  const totalBani = Math.round(amount * 100);
  return [Math.floor(totalBani / 100), totalBani % 100];
}

/** "un leu", "doi lei", "douăzeci de lei". */
function spellCount(
  /** How many. */
  count: number,
  /** The name of one, like "leu". */
  singularName: string,
  /** The name of several, like "lei". */
  pluralName: string,
): string {
  return count === 1 ? `un ${singularName}` : `${spellNumber(count)} ${count ? getDeParticle(count) : ''}${pluralName}`;
}

/** Spells a whole number below a billion, counting something masculine such as "lei". */
function spellNumber(
  /** The whole number to spell. */
  wholeNumber: number,
): string {
  if (wholeNumber === 0) return 'zero';
  return [
    spellGroup(Math.floor(wholeNumber / 1e6), 'un milion', 'milioane', 'neuter'),
    spellGroup(Math.floor(wholeNumber / 1000) % 1000, 'o mie', 'mii', 'feminine'),
    spellBelowThousand(wholeNumber % 1000, 'masculine'),
  ].filter(Boolean).join(' ');
}

/** The millions or thousands of a number: "două mii", "douăzeci de mii". Empty for none. */
function spellGroup(
  /** How many millions or thousands, below a thousand. */
  groupCount: number,
  /** The words for exactly one, like "o mie". */
  oneInWords: string,
  /** The name of several, like "mii". */
  pluralName: string,
  /** Whether "mii" or "milioane" are counted, which changes "doi" into "două". */
  gender: Gender,
): string {
  if (groupCount === 0) return '';
  return groupCount === 1 ? oneInWords : `${spellBelowThousand(groupCount, gender)} ${getDeParticle(groupCount)}${pluralName}`;
}

/** A number below a thousand in words: "două sute douăzeci și unu". Empty for 0. */
function spellBelowThousand(
  /** The number, from 0 to 999. */
  belowThousand: number,
  /** What is counted. */
  gender: Gender,
): string {
  const hundredCount = Math.floor(belowThousand / 100);
  const lastTwoDigits = belowThousand % 100;
  const lastTwoDigitsInWords = lastTwoDigits < 20
    ? spellUnit(lastTwoDigits, gender)
    : [TENS.at(Math.floor(lastTwoDigits / 10)), spellUnit(lastTwoDigits % 10, gender)].filter(Boolean).join(' și ');
  const hundredsInWords = hundredCount === 1 ? 'o sută' : hundredCount ? `${spellUnit(hundredCount, 'feminine')} sute` : '';
  return [hundredsInWords, lastTwoDigitsInWords].filter(Boolean).join(' ');
}

/** A number below 20 in words. 1, 2 and 12 agree with what is counted: "doi lei", "două mii", "două milioane". */
function spellUnit(
  /** The number, from 0 to 19. */
  unitNumber: number,
  /** What is counted. */
  gender: Gender,
): string {
  if (unitNumber === 1 && gender === 'feminine') return 'una';
  if (unitNumber === 2 && gender !== 'masculine') return 'două';
  if (unitNumber === 12 && gender !== 'masculine') return 'douăsprezece';
  const unitWord = UNITS.at(unitNumber);
  if (unitWord == null) throw new Error(`Doar numerele de la 0 la 19 au un nume al lor, nu ${unitNumber}`);
  return unitWord;
}

/** "19 mii", but "20 de mii" and "100 de mii". */
function getDeParticle(
  /** The number before the noun. */
  countedNumber: number,
): string {
  return countedNumber % 100 === 0 || countedNumber % 100 >= 20 ? 'de ' : '';
}

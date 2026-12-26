// The price as the contract wants it: in figures and in Romanian words.
import { parseAmount } from '@formulare/engine/amounts';

type Gender = 'masculine' | 'feminine' | 'neuter';

const UNITS = ['', 'unu', 'doi', 'trei', 'patru', 'cinci', 'șase', 'șapte', 'opt', 'nouă', 'zece', 'unsprezece', 'doisprezece', 'treisprezece',
  'paisprezece', 'cincisprezece', 'șaisprezece', 'șaptesprezece', 'optsprezece', 'nouăsprezece'];
const TENS = ['', '', 'douăzeci', 'treizeci', 'patruzeci', 'cincizeci', 'șaizeci', 'șaptezeci', 'optzeci', 'nouăzeci'];

/**
 * Spells a whole number below a billion in Romanian words, counting something masculine such as "lei".
 */
export function spellNumber(
  /** The whole number to spell, from 0 up to 999 999 999. */
  wholeNumber: number,
): string {
  return wholeNumber === 0 ? 'zero' : [
    spellGroup(Math.floor(wholeNumber / 1e6), 'un milion', 'milioane', 'neuter'),
    spellGroup(Math.floor(wholeNumber / 1000) % 1000, 'o mie', 'mii', 'feminine'),
    spellBelowThousand(wholeNumber % 1000, 'masculine'),
  ].filter(Boolean).join(' ');
}

/**
 * Spells a typed price in Romanian words: "12500,5" -> "douăsprezece mii cinci sute de lei și cincizeci de bani".
 * Gives undefined when the text is not an amount we can write in words.
 */
export function spellPrice(
  /** The price as the user typed it. */
  typedPrice: unknown,
): string | undefined {
  const priceParts = splitLeiAndBani(typedPrice);
  if (!priceParts) return undefined;
  const [lei, bani] = priceParts;
  return spellCount(lei, 'leu', 'lei') + (bani ? ` și ${spellCount(bani, 'ban', 'bani')}` : '');
}

/**
 * Writes a typed price in figures the Romanian way: "12500,5" -> "12.500,50".
 * Gives undefined when the text is not an amount we can split into lei and bani.
 */
export function formatPrice(
  /** The price as the user typed it. */
  typedPrice: unknown,
): string | undefined {
  const priceParts = splitLeiAndBani(typedPrice);
  if (!priceParts) return undefined;
  const [lei, bani] = priceParts;
  return String(lei).replace(/\B(?=(\d{3})+$)/g, '.') + (bani ? `,${String(bani).padStart(2, '0')}` : '');
}

/**
 * Spells a number below twenty. 1, 2 and 12 agree with what is counted: "doi lei", "două mii", "două milioane".
 */
function spellUnit(
  /** A whole number from 0 to 19. */
  unitNumber: number,
  /** The grammatical gender of what is counted. */
  gender: Gender,
): string {
  if (unitNumber === 1 && gender === 'feminine') return 'una';
  if (unitNumber === 2 && gender !== 'masculine') return 'două';
  if (unitNumber === 12 && gender !== 'masculine') return 'douăsprezece';
  return UNITS[unitNumber];
}

/**
 * Spells a number below a thousand.
 */
function spellBelowThousand(
  /** A whole number from 0 to 999. */
  smallNumber: number,
  /** The grammatical gender of what is counted. */
  gender: Gender,
): string {
  const hundreds = Math.floor(smallNumber / 100);
  const belowHundred = smallNumber % 100;
  const tensWords = belowHundred < 20
    ? spellUnit(belowHundred, gender)
    : [TENS[Math.floor(belowHundred / 10)], spellUnit(belowHundred % 10, gender)].filter(Boolean).join(' și ');
  return [hundreds === 1 ? 'o sută' : hundreds ? `${spellUnit(hundreds, 'feminine')} sute` : '', tensWords].filter(Boolean).join(' ');
}

/**
 * Gives the "de " that goes before what is counted: "19 mii", but "20 de mii" and "100 de mii".
 */
function getDeParticle(
  /** How many things are counted. */
  count: number,
): string {
  return count % 100 === 0 || count % 100 >= 20 ? 'de ' : '';
}

/**
 * Spells one group of the number, such as the thousands or the millions, with its noun.
 */
function spellGroup(
  /** How many of the group there are, from 0 to 999. */
  count: number,
  /** The words for exactly one, such as "o mie". */
  singularWords: string,
  /** The noun for more than one, such as "mii". */
  pluralNoun: string,
  /** The grammatical gender of the noun. */
  gender: Gender,
): string {
  return count === 0 ? '' : count === 1 ? singularWords : `${spellBelowThousand(count, gender)} ${getDeParticle(count)}${pluralNoun}`;
}

/**
 * Spells a count of a masculine thing, such as lei or bani, with its noun.
 */
function spellCount(
  /** How many things are counted. */
  count: number,
  /** The noun for one, such as "leu". */
  singularNoun: string,
  /** The noun for more than one, such as "lei". */
  pluralNoun: string,
): string {
  return count === 1 ? `un ${singularNoun}` : `${spellNumber(count)} ${count ? getDeParticle(count) : ''}${pluralNoun}`;
}

/**
 * Splits a typed price into [lei, bani], or gives undefined if it is not an amount we can write in words.
 */
function splitLeiAndBani(
  /** The price as the user typed it. */
  typedPrice: unknown,
): [number, number] | undefined {
  const amount = parseAmount(typedPrice);
  if (amount === undefined || amount >= 1e9) return undefined;
  const totalBani = Math.round(amount * 100);
  return [Math.floor(totalBani / 100), totalBani % 100];
}

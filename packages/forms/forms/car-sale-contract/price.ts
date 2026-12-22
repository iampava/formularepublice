// The price as the contract wants it: in figures and in Romanian words.
import { parseAmount } from '@formulare/engine/amounts';

type Gender = 'masculine' | 'feminine' | 'neuter';

const UNITS = ['', 'unu', 'doi', 'trei', 'patru', 'cinci', 'șase', 'șapte', 'opt', 'nouă', 'zece', 'unsprezece', 'doisprezece', 'treisprezece',
  'paisprezece', 'cincisprezece', 'șaisprezece', 'șaptesprezece', 'optsprezece', 'nouăsprezece'];
const TENS = ['', '', 'douăzeci', 'treizeci', 'patruzeci', 'cincizeci', 'șaizeci', 'șaptezeci', 'optzeci', 'nouăzeci'];

/** 1, 2 and 12 agree with what is counted: "doi lei", "două mii", "două milioane". */
function unit(n: number, gender: Gender): string {
  if (n === 1 && gender === 'feminine') return 'una';
  if (n === 2 && gender !== 'masculine') return 'două';
  if (n === 12 && gender !== 'masculine') return 'douăsprezece';
  return UNITS[n];
}

function belowThousand(n: number, gender: Gender): string {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const tens = rest < 20 ? unit(rest, gender) : [TENS[Math.floor(rest / 10)], unit(rest % 10, gender)].filter(Boolean).join(' și ');
  return [hundreds === 1 ? 'o sută' : hundreds ? `${unit(hundreds, 'feminine')} sute` : '', tens].filter(Boolean).join(' ');
}

/** "19 mii", but "20 de mii" and "100 de mii". */
const de = (n: number) => (n % 100 === 0 || n % 100 >= 20 ? 'de ' : '');

const group = (n: number, one: string, many: string, gender: Gender) =>
  (n === 0 ? '' : n === 1 ? one : `${belowThousand(n, gender)} ${de(n)}${many}`);

/** Whole numbers below a billion, counting something masculine such as "lei". */
export const inWords = (n: number): string => (n === 0 ? 'zero' : [
  group(Math.floor(n / 1e6), 'un milion', 'milioane', 'neuter'),
  group(Math.floor(n / 1000) % 1000, 'o mie', 'mii', 'feminine'),
  belowThousand(n % 1000, 'masculine'),
].filter(Boolean).join(' '));

const counted = (n: number, one: string, many: string) => (n === 1 ? `un ${one}` : `${inWords(n)} ${n ? de(n) : ''}${many}`);

/** [lei, bani], or undefined if it is not an amount we can write in words. */
function split(typed: unknown): [number, number] | undefined {
  const value = parseAmount(typed);
  if (value === undefined || value >= 1e9) return undefined;
  const bani = Math.round(value * 100);
  return [Math.floor(bani / 100), bani % 100];
}

/** "12500,5" -> "douăsprezece mii cinci sute de lei și cincizeci de bani" */
export function priceInWords(typed: unknown): string | undefined {
  const parts = split(typed);
  if (!parts) return undefined;
  const [lei, bani] = parts;
  return counted(lei, 'leu', 'lei') + (bani ? ` și ${counted(bani, 'ban', 'bani')}` : '');
}

/** "12500,5" -> "12.500,50" */
export function priceInFigures(typed: unknown): string | undefined {
  const parts = split(typed);
  if (!parts) return undefined;
  const [lei, bani] = parts;
  return String(lei).replace(/\B(?=(\d{3})+$)/g, '.') + (bani ? `,${String(bani).padStart(2, '0')}` : '');
}

// The price as the contract wants it: in figures and in Romanian words.
import { parseAmount } from '@formulare/engine/amounts';

type Gender = 'masculine' | 'feminine' | 'neuter';

const UNITS = ['', 'unu', 'doi', 'trei', 'patru', 'cinci', 'șase', 'șapte', 'opt', 'nouă', 'zece', 'unsprezece', 'doisprezece', 'treisprezece',
  'paisprezece', 'cincisprezece', 'șaisprezece', 'șaptesprezece', 'optsprezece', 'nouăsprezece'];
const TENS = ['', '', 'douăzeci', 'treizeci', 'patruzeci', 'cincizeci', 'șaizeci', 'șaptezeci', 'optzeci', 'nouăzeci'];

/** 1, 2 and 12 agree with what is counted: "doi lei", "două mii", "două milioane". */
function spellUnit(n: number, gender: Gender): string {
  if (n === 1 && gender === 'feminine') return 'una';
  if (n === 2 && gender !== 'masculine') return 'două';
  if (n === 12 && gender !== 'masculine') return 'douăsprezece';
  const unit = UNITS.at(n);
  if (unit == null) throw new Error(`Doar numerele de la 0 la 19 au un nume al lor, nu ${n}`);
  return unit;
}

function spellBelowThousand(n: number, gender: Gender): string {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const tens = rest < 20 ? spellUnit(rest, gender) : [TENS[Math.floor(rest / 10)], spellUnit(rest % 10, gender)].filter(Boolean).join(' și ');
  return [hundreds === 1 ? 'o sută' : hundreds ? `${spellUnit(hundreds, 'feminine')} sute` : '', tens].filter(Boolean).join(' ');
}

/** "19 mii", but "20 de mii" and "100 de mii". */
const getDeParticle = (n: number) => (n % 100 === 0 || n % 100 >= 20 ? 'de ' : '');

const spellGroup = (n: number, one: string, many: string, gender: Gender) =>
  (n === 0 ? '' : n === 1 ? one : `${spellBelowThousand(n, gender)} ${getDeParticle(n)}${many}`);

const spellCount = (n: number, one: string, many: string) => (n === 1 ? `un ${one}` : `${spellNumber(n)} ${n ? getDeParticle(n) : ''}${many}`);

/** [lei, bani], or null if it is not an amount we can write in words. */
function split(typed: unknown): [number, number] | null {
  const value = parseAmount(typed);
  if (value == null || value >= 1e9) return null;
  const bani = Math.round(value * 100);
  return [Math.floor(bani / 100), bani % 100];
}

/** "12500,5" -> "douăsprezece mii cinci sute de lei și cincizeci de bani" */
export function spellPrice(typed: unknown): string | null {
  const parts = split(typed);
  if (!parts) return null;
  const [lei, bani] = parts;
  return spellCount(lei, 'leu', 'lei') + (bani ? ` și ${spellCount(bani, 'ban', 'bani')}` : '');
}

/** "12500,5" -> "12.500,50" */
export function formatPrice(typed: unknown): string | null {
  const parts = split(typed);
  if (!parts) return null;
  const [lei, bani] = parts;
  return String(lei).replace(/\B(?=(\d{3})+$)/g, '.') + (bani ? `,${String(bani).padStart(2, '0')}` : '');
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

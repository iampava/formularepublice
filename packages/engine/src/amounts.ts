/**
 * Reads "2500", "2.500", "2500,50" or "2 500 lei"; null if it is not an amount.
 */
export function parseAmount(
  /** The answer as typed. */
  typed: unknown,
): number | null {
  const text = String(typed ?? '').replace(/\s|lei|ron/gi, '');
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(text)) return Number(text.replaceAll('.', '').replace(',', '.'));
  return /^\d+([.,]\d{1,2})?$/.test(text) ? Number(text.replace(',', '.')) : null;
}

/**
 * Writes an amount the Romanian way: no decimals when whole, otherwise two after a comma.
 */
export function formatAmount(
  /** The amount. */
  value: number,
): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace('.', ',');
}

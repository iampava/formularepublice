// The banks of Romanian IBANs, so the bank's name can be suggested from an IBAN.

/** The four letters of the bank inside a Romanian IBAN, and the bank's name. Unknown ones are simply typed by the user. */
const BANK_NAMES_BY_CODE: Record<string, string> = {
  BTRL: 'Banca Transilvania', RNCB: 'BCR', BRDE: 'BRD', INGB: 'ING Bank', RZBR: 'Raiffeisen Bank', BACX: 'UniCredit Bank',
  CECE: 'CEC Bank', UGBI: 'Garanti BBVA', REVO: 'Revolut Bank', BREL: 'Libra Internet Bank',
};

/** The name of the bank of a Romanian IBAN, or `null` for a bank we do not know. */
export function getBankFromIban(
  /** The IBAN as typed, with or without spaces. */
  iban: string,
): string | null {
  return BANK_NAMES_BY_CODE[iban.replace(/\s/g, '').slice(4, 8).toUpperCase()] ?? null;
}

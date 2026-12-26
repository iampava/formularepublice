import { parseAmount } from './amounts';

// Each validator gets a trimmed, non-empty string and returns an error message or ''.

/**
 * Checks a Romanian personal numeric code, with its check digit.
 */
export function validateCnp(
  /** The trimmed, non-empty answer. */
  typedText: string,
): string {
  if (!/^\d{13}$/.test(typedText)) return 'CNP-ul are exact 13 cifre.';
  const checksumWeights = '279146358279';
  const checksum = [...checksumWeights].reduce((total, keyDigit, digitIndex) => total + Number(keyDigit) * Number(typedText[digitIndex]), 0) % 11;
  return (checksum === 10 ? 1 : checksum) === Number(typedText[12]) ? '' : 'CNP-ul nu este valid. Verificați cifrele.';
}

/**
 * Checks a Romanian IBAN, with its check digits.
 */
export function validateIban(
  /** The trimmed, non-empty answer. */
  typedText: string,
): string {
  const compactIban = typedText.replace(/\s/g, '').toUpperCase();
  if (!/^RO\d{2}[A-Z]{4}[A-Z0-9]{16}$/.test(compactIban)) return 'Un IBAN românesc începe cu RO și are 24 de caractere.';
  const digits = (compactIban.slice(4) + compactIban.slice(0, 4)).replace(/[A-Z]/g, (letter) => String(letter.charCodeAt(0) - 55));
  let remainder = 0;
  for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
  return remainder === 1 ? '' : 'IBAN-ul nu este valid. Verificați caracterele.';
}

/**
 * Checks a phone number of 10 to 15 digits, with an optional leading +.
 */
export function validatePhone(
  /** The trimmed, non-empty answer. */
  typedText: string,
): string {
  return /^\+?\d{10,15}$/.test(typedText.replace(/[\s.\-()]/g, '')) ? '' : 'Numărul de telefon nu pare complet.';
}

/**
 * Checks an e-mail address.
 */
export function validateEmail(
  /** The trimmed, non-empty answer. */
  typedText: string,
): string {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typedText) ? '' : 'Adresa de e-mail nu este validă.';
}

/**
 * Checks a stored date: YYYY-MM-DD, a year from 1900 to 2099, and a day that exists in the calendar.
 */
export function validateDate(
  /** The trimmed, non-empty answer, as stored (the input shows it as zz.ll.aaaa). */
  typedText: string,
): string {
  if (!/^(19|20)\d{2}-\d{2}-\d{2}$/.test(typedText)) return 'Scrieți data ca zi.lună.an, de exemplu 05.03.2024.';
  const typedDate = new Date(`${typedText}T00:00:00Z`);
  return !Number.isNaN(typedDate.getTime()) && typedDate.toISOString().startsWith(typedText) ? '' : 'Această dată nu există.';
}

/**
 * Checks a sector of Bucharest, 1 to 6.
 */
export function validateSector(
  /** The trimmed, non-empty answer. */
  typedText: string,
): string {
  return /^[1-6]$/.test(typedText) ? '' : 'Sectorul este între 1 și 6.';
}

/**
 * Checks an amount of money, as `parseAmount` reads it.
 */
export function validateAmount(
  /** The trimmed, non-empty answer. */
  typedText: string,
): string {
  return parseAmount(typedText) === undefined ? 'Scrieți suma doar cu cifre, de exemplu 2500.' : '';
}

/**
 * Checks a number, whole or with decimals.
 */
export function validateNumber(
  /** The trimmed, non-empty answer. */
  typedText: string,
): string {
  return /^\d+([.,]\d+)?$/.test(typedText) ? '' : 'Scrieți doar cifre.';
}

/** The names a form uses in `check`. */
export const validators = {
  cnp: validateCnp,
  iban: validateIban,
  phone: validatePhone,
  email: validateEmail,
  date: validateDate,
  sector: validateSector,
  amount: validateAmount,
  number: validateNumber,
};

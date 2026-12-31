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
  const checksum = [...checksumWeights].reduce((total, weight, digitIndex) => total + Number(weight) * Number(typedText[digitIndex]), 0) % 11;
  return (checksum === 10 ? 1 : checksum) === Number(typedText.at(12)) ? '' : 'CNP-ul nu este valid. Verificați cifrele.';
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
 * Checks a number, whole or with decimals.
 */
export function validateNumber(
  /** The trimmed, non-empty answer. */
  typedText: string,
): string {
  return /^\d+([.,]\d+)?$/.test(typedText) ? '' : 'Scrieți doar cifre.';
}

/** Whether a Romanian company's tax ID (CUI/CIF) has the right check digit. It may be typed with "RO" before it and with spaces. */
export function isCompanyTaxId(
  /** The tax ID as typed. */
  typedTaxId: string,
): boolean {
  const bareTaxId = typedTaxId.replace(/^\s*RO/i, '').replace(/\s/g, '');
  if (!/^\d{2,10}$/.test(bareTaxId)) return false;
  const checkDigitWeights = '753217532';
  const weightedSum = [...bareTaxId.slice(0, -1).padStart(9, '0')]
    .reduce((sum, digit, digitIndex) => sum + Number(digit) * Number(checkDigitWeights.charAt(digitIndex)), 0);
  return ((weightedSum * 10) % 11) % 10 === Number(bareTaxId.at(-1));
}

/** The first two digits of the year of birth, by the first digit of a CNP, for people born from 1900 to 2099. */
const CENTURIES_BY_FIRST_CNP_DIGIT = new Map([['1', '19'], ['2', '19'], ['5', '20'], ['6', '20']]);

/**
 * The date of birth in a CNP, as "YYYY-MM-DD", for people born from 1900 to 2099: the first digit is 1 or 2 for the 1900s, 5 or 6 for the 2000s.
 * Null when the CNP is not valid, or is of someone else, like a foreign resident.
 */
export function getBirthDateFromCnp(
  /** The CNP as typed. */
  typedCnp: string,
): string | null {
  const cnp = typedCnp.trim();
  if (validateCnp(cnp) !== '') return null;
  const century = CENTURIES_BY_FIRST_CNP_DIGIT.get(cnp.charAt(0));
  if (century == null) return null;
  const birthDate = `${century}${cnp.slice(1, 3)}-${cnp.slice(3, 5)}-${cnp.slice(5, 7)}`;
  return validateDate(birthDate) === '' ? birthDate : null;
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

/** Checks that an amount can be read the way people write it, such as "2.500" or "2500,50". */
function validateAmount(
  /** The amount as typed, trimmed and not empty. */
  typedAmount: string,
): string {
  return parseAmount(typedAmount) == null ? 'Scrieți suma doar cu cifre, de exemplu 2500.' : '';
}

import { parseAmount } from './amounts';

// Each validator gets a trimmed, non-empty string and returns an error message or ''.

export function validateCnp(v: string): string {
  if (!/^\d{13}$/.test(v)) return 'CNP-ul are exact 13 cifre.';
  const key = '279146358279';
  const sum = [...key].reduce((s, k, i) => s + Number(k) * Number(v[i]), 0) % 11;
  return (sum === 10 ? 1 : sum) === Number(v.at(12)) ? '' : 'CNP-ul nu este valid. Verificați cifrele.';
}

export function validateIban(v: string): string {
  const s = v.replace(/\s/g, '').toUpperCase();
  if (!/^RO\d{2}[A-Z]{4}[A-Z0-9]{16}$/.test(s)) return 'Un IBAN românesc începe cu RO și are 24 de caractere.';
  const digits = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rem = 0;
  for (const d of digits) rem = (rem * 10 + Number(d)) % 97;
  return rem === 1 ? '' : 'IBAN-ul nu este valid. Verificați caracterele.';
}

export function validatePhone(v: string): string {
  return /^\+?\d{10,15}$/.test(v.replace(/[\s.\-()]/g, '')) ? '' : 'Numărul de telefon nu pare complet.';
}

export function validateEmail(v: string): string {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Adresa de e-mail nu este validă.';
}

export function validateDate(v: string): string {
  const bad = 'Scrieți data ca zi.lună.an, de exemplu 05.03.2024.';
  if (!/^(19|20)\d{2}-\d{2}-\d{2}$/.test(v)) return bad;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v) ? '' : 'Această dată nu există.';
}

export function validateSector(v: string): string {
  return /^[1-6]$/.test(v) ? '' : 'Sectorul este între 1 și 6.';
}

export function validateNumber(v: string): string {
  return /^\d+([.,]\d+)?$/.test(v) ? '' : 'Scrieți doar cifre.';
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

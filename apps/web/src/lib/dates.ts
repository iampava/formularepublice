/**
 * The text to show for a stored date: stored as ISO once complete, shown and typed as zz.ll.aaaa.
 */
export function showDate(
  /** The stored value: an ISO date once complete, otherwise what was typed so far. */
  storedValue = '',
): string {
  return /^\d{4}-\d\d-\d\d$/.test(storedValue) ? storedValue.split('-').reverse().join('.') : storedValue;
}

/**
 * Turns what was typed ("5032024", "5.3.2024", "05.03.20") into the text to show and the value to store.
 */
export function typeDate(
  /** What is in the input right now. */
  typedText: string,
): { shown: string; value: string } {
  const [dayPart, monthPart, yearPart, ...extraParts] = typedText.split(/[./\-\s]+/);
  const complete = dayPart !== undefined && monthPart !== undefined && yearPart?.length === 4 && extraParts.length === 0;
  const digits = complete ? dayPart.padStart(2, '0') + monthPart.padStart(2, '0') + yearPart : typedText.replace(/\D/g, '').slice(0, 8);
  if (digits.length === 8) {
    const [day, month, year] = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)];
    return { shown: `${day}.${month}.${year}`, value: `${year}-${month}-${day}` };
  }
  // Someone typing separators themselves ("5.3.") is left alone until the year is complete.
  const ownSeparators = !/^\d*$/.test(typedText.replace(/^(\d\d)\.(\d)/, '$1$2').replace(/^(\d{4})\.(\d)/, '$1$2'));
  const shown = ownSeparators ? typedText : [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('.');
  return { shown, value: shown };
}

/** Stored as ISO once complete; shown and typed as zz.ll.aaaa. */
export const showDate = (value = '') => (/^\d{4}-\d\d-\d\d$/.test(value) ? value.split('-').reverse().join('.') : value);

/** Turns what was typed ("5032024", "5.3.2024", "05.03.20") into the text to show and the value to store. */
export function typeDate(raw: string): { shown: string; value: string } {
  const parts = raw.split(/[.\/\-\s]+/);
  const complete = parts.length === 3 && parts[2].length === 4;
  const digits = complete ? parts[0].padStart(2, '0') + parts[1].padStart(2, '0') + parts[2] : raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length === 8) {
    const [d, m, y] = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)];
    return { shown: `${d}.${m}.${y}`, value: `${y}-${m}-${d}` };
  }
  // Someone typing separators themselves ("5.3.") is left alone until the year is complete.
  const ownSeparators = !/^\d*$/.test(raw.replace(/^(\d\d)\.(\d)/, '$1$2').replace(/^(\d{4})\.(\d)/, '$1$2'));
  const shown = ownSeparators ? raw : [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('.');
  return { shown, value: shown };
}

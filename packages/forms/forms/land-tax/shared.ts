// Building blocks for local tax forms with printed words to choose from and one-line addresses. Also used by the Bucharest Sector 6 forms.
import { addressFields, always, and, inBucharest, only, opt } from '@formulare/engine/kit';
import { date } from '@formulare/engine/validators';
import type { Data, Field, When } from '@formulare/engine/types';

/** Written on the PDF but never asked. */
export const written = (pdf: string, get: (d: Data) => string | undefined): Field => ({ key: `written_${pdf}`, label: pdf, pdf, derive: { when: always, get } });

/** Underlines a printed word with long dashes: thicker than underscores, so they survive printing. `width` is that of the word, in points; a dash is 10.5 wide and shrinks to fit. */
export const underline = (pdf: string, width: number, when: When): Field => written(pdf, (d) => (when(d) ? '—'.repeat(Math.ceil(width / 10.5)) : undefined));

export const is = (key: string, value: string): When => (d) => d[key] === value;
export const isFilled = (key: string): When => (d) => Boolean(String(d[key] ?? '').trim());
export const joined = (parts: (string | undefined | false)[], separator = ', ') => parts.map((p) => p && String(p).trim()).filter(Boolean).join(separator);

export const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
/** The parts of a complete date, as they go into "..... / ..... 20....". Undefined while it is half-typed. */
export const dateParts = (iso: string | undefined) => {
  if (!iso || date(iso)) return undefined;
  const [year, month, day] = iso.split('-');
  return { day, month, year };
};
export const readableDate = (iso: string | undefined) => {
  const parts = dateParts(iso);
  return parts && `${parts.day}.${parts.month}.${parts.year}`;
};

export const ID_TYPES = [opt('CI', 'Carte de identitate'), opt('BI', 'Buletin de identitate (model vechi)'), opt('passport', 'Pașaport')];

const inCapital = (who: string): When => (d) => /^bucure[sșş]ti$/i.test(String(d[`${who}_county`] ?? '').trim());

/** A full address on one screen. In Bucharest the city is not asked again; elsewhere a village can be added. */
export const address = (who: string, applies: When, autofill = false): Field[] => {
  const place = (part: string) => `${who}_${part}`;
  const base = addressFields(who, {
    county: place('county'), city: place('city'), sector: 'asked here, written elsewhere', street: place('street'),
    number: place('number'), building: place('building'), entrance: place('entrance'), apartment: place('apartment'),
  }, autofill).flatMap((f): Field[] => {
    if (f.key === place('city')) return [{ ...f, hint: 'Municipiul, orașul sau comuna', derive: { when: and(applies, inCapital(who)), get: () => 'București' } }];
    if (f.key === place('sector')) {
      return [{ ...f, pdf: undefined }, { key: place('village'), label: 'Satul', w: 3, hint: 'Doar dacă locuiți într-o comună', show: (d) => isFilled(place('city'))(d) && !inBucharest(who)(d) }];
    }
    if (f.key === place('street')) return [{ ...f, req: false, hint: 'Lăsați gol dacă localitatea nu are străzi.' }];
    if (f.key === place('apartment')) return [{ key: place('floor'), label: 'Etaj', w: 2, pdf: place('floor') }, f];
    return [f];
  });
  return only(applies, [...base, { key: place('postcode'), label: 'Cod poștal', w: 4, numeric: true, pdf: place('postcode'), auto: autofill ? 'postal-code' : undefined }]);
};
/** "Sector 6" or the village, for blanks that mean either. */
export const villageOrSector = (who: string) => (d: Data): string | undefined => {
  if (inBucharest(who)(d)) return d[`${who}_sector`] && `Sector ${d[`${who}_sector`]}`;
  return isFilled(`${who}_city`)(d) ? d[`${who}_village`] : undefined;
};
/** The street part of an address, on one line. */
export const streetLine = (who: string, d: Data) => joined([
  joined([d[`${who}_street`], d[`${who}_number`] && `nr. ${d[`${who}_number`]}`], ' '),
  ...[['building', 'bl.'], ['entrance', 'sc.'], ['floor', 'et.'], ['apartment', 'ap.']].map(([part, short]) => d[`${who}_${part}`] && `${short} ${d[`${who}_${part}`]}`),
]);

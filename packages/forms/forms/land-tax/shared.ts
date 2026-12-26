// Building blocks for local tax forms with printed words to choose from and one-line addresses. Also used by the Bucharest Sector 6 forms.
import { createAddressFields, isAlwaysTrue, combineConditions, isInBucharest, showOnlyWhen, createOption } from '@formulare/engine/kit';
import { validateDate } from '@formulare/engine/validators';
import type { Data, Field, When } from '@formulare/engine/types';

/** Written on the PDF but never asked. */
export const createWrittenField = (pdf: string, get: (d: Data) => string | undefined): Field => ({ key: `written_${pdf}`, label: pdf, pdf, derive: { when: isAlwaysTrue, get } });

/** Underlines a printed word with long dashes: thicker than underscores, so they survive printing. `width` is that of the word, in points; a dash is 10.5 wide and shrinks to fit. */
export const createUnderlineField = (pdf: string, width: number, when: When): Field => createWrittenField(pdf, (d) => (when(d) ? '—'.repeat(Math.ceil(width / 10.5)) : undefined));

export const is = (key: string, value: string): When => (d) => d[key] === value;
export const isFilled = (key: string): When => (d) => Boolean(String(d[key] ?? '').trim());
export const joinParts = (parts: (string | undefined | false)[], separator = ', ') => parts.map((p) => p && String(p).trim()).filter(Boolean).join(separator);

export const getToday = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
/** The parts of a complete date, as they go into "..... / ..... 20....". Undefined while it is half-typed. */
export const getDateParts = (iso: string | undefined) => {
  if (!iso || validateDate(iso)) return undefined;
  const [year, month, day] = iso.split('-');
  return { day, month, year };
};
export const formatReadableDate = (iso: string | undefined) => {
  const parts = getDateParts(iso);
  return parts && `${parts.day}.${parts.month}.${parts.year}`;
};

export const ID_TYPES = [createOption('CI', 'Carte de identitate'), createOption('BI', 'Buletin de identitate (model vechi)'), createOption('passport', 'Pașaport')];

const isInCapital = (who: string): When => (d) => /^bucure[sșş]ti$/i.test(String(d[`${who}_county`] ?? '').trim());

/** A full address on one screen. In Bucharest the city is not asked again; elsewhere a village can be added. */
export const createAddressQuestions = (who: string, applies: When, autofill = false): Field[] => {
  const getPlaceKey = (part: string) => `${who}_${part}`;
  const base = createAddressFields(who, {
    county: getPlaceKey('county'), city: getPlaceKey('city'), sector: 'asked here, written elsewhere', street: getPlaceKey('street'),
    number: getPlaceKey('number'), building: getPlaceKey('building'), entrance: getPlaceKey('entrance'), apartment: getPlaceKey('apartment'),
  }, autofill).flatMap((f): Field[] => {
    if (f.key === getPlaceKey('city')) return [{ ...f, hint: 'Municipiul, orașul sau comuna', derive: { when: combineConditions(applies, isInCapital(who)), get: () => 'București' } }];
    if (f.key === getPlaceKey('sector')) {
      return [{ ...f, pdf: undefined }, { key: getPlaceKey('village'), label: 'Satul', w: 3, hint: 'Doar dacă locuiți într-o comună', show: (d) => isFilled(getPlaceKey('city'))(d) && !isInBucharest(who)(d) }];
    }
    if (f.key === getPlaceKey('street')) return [{ ...f, req: false, hint: 'Lăsați gol dacă localitatea nu are străzi.' }];
    if (f.key === getPlaceKey('apartment')) return [{ key: getPlaceKey('floor'), label: 'Etaj', w: 2, pdf: getPlaceKey('floor') }, f];
    return [f];
  });
  return showOnlyWhen(applies, [...base, { key: getPlaceKey('postcode'), label: 'Cod poștal', w: 4, numeric: true, pdf: getPlaceKey('postcode'), auto: autofill ? 'postal-code' : undefined }]);
};
/** "Sector 6" or the village, for blanks that mean either. */
export const getVillageOrSector = (who: string) => (d: Data): string | undefined => {
  if (isInBucharest(who)(d)) return d[`${who}_sector`] && `Sector ${d[`${who}_sector`]}`;
  return isFilled(`${who}_city`)(d) ? d[`${who}_village`] : undefined;
};
/** The street part of an address, on one line. */
export const getStreetLine = (who: string, d: Data) => joinParts([
  joinParts([d[`${who}_street`], d[`${who}_number`] && `nr. ${d[`${who}_number`]}`], ' '),
  ...[['building', 'bl.'], ['entrance', 'sc.'], ['floor', 'et.'], ['apartment', 'ap.']].map(([part, short]) => d[`${who}_${part}`] && `${short} ${d[`${who}_${part}`]}`),
]);

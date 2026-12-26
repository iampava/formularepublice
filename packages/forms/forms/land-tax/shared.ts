// Building blocks for local tax forms with printed words to choose from and one-line addresses. Also used by the Bucharest Sector 6 forms.
import { createAddressFields, isAlwaysTrue, combineConditions, isInBucharest, showOnlyWhen, createOption } from '@formulare/engine/kit';
import { validateDate } from '@formulare/engine/validators';
import type { Data, Field, When } from '@formulare/engine/types';

export const ID_TYPES = [createOption('CI', 'Carte de identitate'), createOption('BI', 'Buletin de identitate (model vechi)'), createOption('passport', 'Pașaport')];

/**
 * Creates a field that is written on the PDF but never asked.
 */
export function createWrittenField(
  /** The name of the PDF box the text goes into. */
  pdf: string,
  /** Works out the text from the answers; undefined leaves the box empty. */
  get: (answers: Data) => string | undefined,
): Field {
  return { key: `written_${pdf}`, label: pdf, pdf, derive: { when: isAlwaysTrue, get } };
}

/**
 * Creates a field that underlines a printed word with long dashes: thicker than underscores, so they survive printing.
 */
export function createUnderlineField(
  /** The name of the PDF box over the printed word. */
  pdf: string,
  /** The width of the word, in points; a dash is 10.5 wide and shrinks to fit. */
  width: number,
  /** When the word is underlined. */
  when: When,
): Field {
  return createWrittenField(pdf, (answers) => (when(answers) ? '—'.repeat(Math.ceil(width / 10.5)) : undefined));
}

/**
 * Creates a condition that holds when a question has exactly the given answer.
 */
export function hasAnswer(
  /** The key of the question. */
  key: string,
  /** The answer it must have. */
  value: string,
): When {
  return (answers) => answers[key] === value;
}

/**
 * Creates a condition that holds when a question has an answer that is not only spaces.
 */
export function isFilled(
  /** The key of the question. */
  key: string,
): When {
  return (answers) => Boolean(String(answers[key] ?? '').trim());
}

/**
 * Joins the parts that are filled in, trimmed, and skips the empty ones.
 */
export function joinParts(
  /** The parts, where empty, undefined or false ones are left out. */
  parts: (string | undefined | false)[],
  /** What goes between two parts. */
  separator = ', ',
) {
  return parts.map((part) => part && String(part).trim()).filter(Boolean).join(separator);
}

/**
 * Gets today's date in the local time zone, as YYYY-MM-DD.
 */
export function getToday() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/**
 * Gets the parts of a complete date, as they go into "..... / ..... 20....". Undefined while it is half-typed.
 */
export function getDateParts(
  /** The date as YYYY-MM-DD, possibly incomplete. */
  isoDate: string | undefined,
) {
  if (!isoDate || validateDate(isoDate)) return undefined;
  const [year, month, day] = isoDate.split('-');
  return { day, month, year };
}

/**
 * Formats a complete date as DD.MM.YYYY. Undefined while it is half-typed.
 */
export function formatReadableDate(
  /** The date as YYYY-MM-DD, possibly incomplete. */
  isoDate: string | undefined,
) {
  const parts = getDateParts(isoDate);
  return parts && `${parts.day}.${parts.month}.${parts.year}`;
}

/**
 * Creates the questions for a full address on one screen. In Bucharest the city is not asked again; elsewhere a village can be added.
 */
export function createAddressQuestions(
  /** The prefix of the address keys, such as `owner` for `owner_street`. */
  addressKey: string,
  /** When the address is asked. */
  applies: When,
  /** Whether the browser may fill in the address from what it remembers. */
  autofill = false,
): Field[] {
  const getPlaceKey = (part: string) => `${addressKey}_${part}`;
  const addressFields = createAddressFields(addressKey, {
    county: getPlaceKey('county'), city: getPlaceKey('city'), sector: 'asked here, written elsewhere', street: getPlaceKey('street'),
    number: getPlaceKey('number'), building: getPlaceKey('building'), entrance: getPlaceKey('entrance'), apartment: getPlaceKey('apartment'),
  }, autofill).flatMap((field): Field[] => {
    if (field.key === getPlaceKey('city')) return [{ ...field, hint: 'Municipiul, orașul sau comuna', derive: { when: combineConditions(applies, isInCapital(addressKey)), get: () => 'București' } }];
    if (field.key === getPlaceKey('sector')) {
      return [{ ...field, pdf: undefined }, { key: getPlaceKey('village'), label: 'Satul', w: 3, hint: 'Doar dacă locuiți într-o comună', show: (answers) => isFilled(getPlaceKey('city'))(answers) && !isInBucharest(addressKey)(answers) }];
    }
    if (field.key === getPlaceKey('street')) return [{ ...field, req: false, hint: 'Lăsați gol dacă localitatea nu are străzi.' }];
    if (field.key === getPlaceKey('apartment')) return [{ key: getPlaceKey('floor'), label: 'Etaj', w: 2, pdf: getPlaceKey('floor') }, field];
    return [field];
  });
  return showOnlyWhen(applies, [...addressFields, { key: getPlaceKey('postcode'), label: 'Cod poștal', w: 4, numeric: true, pdf: getPlaceKey('postcode'), auto: autofill ? 'postal-code' : undefined }]);
}

/**
 * Creates a getter for "Sector 6" or the village, for blanks that mean either.
 */
export function getVillageOrSector(
  /** The prefix of the address keys, such as `owner` for `owner_sector`. */
  addressKey: string,
) {
  return (answers: Data): string | undefined => {
    if (isInBucharest(addressKey)(answers)) return answers[`${addressKey}_sector`] && `Sector ${answers[`${addressKey}_sector`]}`;
    return isFilled(`${addressKey}_city`)(answers) ? answers[`${addressKey}_village`] : undefined;
  };
}

/**
 * Gets the street part of an address, on one line.
 */
export function getStreetLine(
  /** The prefix of the address keys, such as `owner` for `owner_street`. */
  addressKey: string,
  /** The user's answers. */
  answers: Data,
) {
  return joinParts([
    joinParts([answers[`${addressKey}_street`], answers[`${addressKey}_number`] && `nr. ${answers[`${addressKey}_number`]}`], ' '),
    ...[['building', 'bl.'], ['entrance', 'sc.'], ['floor', 'et.'], ['apartment', 'ap.']].map(([part, abbreviation]) => answers[`${addressKey}_${part}`] && `${abbreviation} ${answers[`${addressKey}_${part}`]}`),
  ]);
}

/**
 * Creates a condition that holds when the county of an address is Bucharest.
 */
function isInCapital(
  /** The prefix of the address keys, such as `owner` for `owner_county`. */
  addressKey: string,
): When {
  return (answers) => /^bucure[sșş]ti$/i.test(String(answers[`${addressKey}_county`] ?? '').trim());
}

// Dates as forms write them. Answers hold dates as "YYYY-MM-DD", the value of a date input.
import { validateDate } from './validators';

/** Today's date in the user's time zone, as "YYYY-MM-DD". */
export const getToday = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

/**
 * The parts of a complete date, as they go into "..... / ..... 20....". Null while it is half-typed.
 * @param isoDate the answer, as "YYYY-MM-DD"
 */
export const getDateParts = (isoDate: string | undefined) => {
  if (!isoDate || validateDate(isoDate)) return null;
  // validateDate passed, so the text is YYYY-MM-DD.
  return { day: isoDate.slice(8, 10), month: isoDate.slice(5, 7), year: isoDate.slice(0, 4) };
};

/**
 * "2024-03-05" -> "05.03.2024". Null while the date is half-typed.
 * @param isoDate the answer, as "YYYY-MM-DD"
 */
export const formatReadableDate = (isoDate: string | undefined) => {
  const dateParts = getDateParts(isoDate);
  return dateParts && `${dateParts.day}.${dateParts.month}.${dateParts.year}`;
};

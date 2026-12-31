// Dates as forms write them. Answers hold dates as "YYYY-MM-DD", the value of a date input.

/**
 * Today's date in the user's time zone, as "YYYY-MM-DD".
 */
export function getToday(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

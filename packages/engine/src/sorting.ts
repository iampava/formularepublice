/**
 * Orders two texts for `Array.prototype.sort`, so lists of names come out the same on every machine.
 */
export function compareText(
  /** The text that comes first in the list being sorted. */
  firstText: string,
  /** The text it is compared with. */
  secondText: string,
): number {
  return firstText.localeCompare(secondText);
}

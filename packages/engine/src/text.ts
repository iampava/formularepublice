// Text helpers shared by the app, the importer and the forms. Nothing here knows about a particular PDF.

/** "Încălzire" -> "Incalzire": takes the accents off letters, so text can be compared or used in names that only allow plain letters. */
export const removeDiacritics = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '');

/** "Iași" -> "iasi", "Taxe locale (primărie)" -> "taxe-locale-primarie" */
export const convertToSlug = (name: string) => removeDiacritics(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Joins the parts that are filled in, each trimmed, skipping the empty and missing ones.
 * @param parts the texts to join; `false`, `null` and `undefined` stand for parts that do not apply
 * @param separator what goes between two parts
 */
export const joinParts = (parts: (string | false | null | undefined)[], separator = ', ') =>
  parts.filter((part) => typeof part === 'string').map((part) => part.trim()).filter(Boolean).join(separator);

/**
 * A person's name as Romanian papers write it: last name first. Empty while neither is known.
 * @param lastName the family name ("Popescu")
 * @param firstName the given names ("Ana Maria")
 */
export const joinFullName = (lastName: string | undefined, firstName: string | undefined) => joinParts([lastName, firstName], ' ');

/**
 * Splits a text over lines of the given lengths, never dropping a word. When the words do not fit, every line is let grow a little, until they do.
 * @param text the text to split
 * @param lineLengths how many characters fit on each line, in order
 */
export function fillLines(text: string, lineLengths: number[]): string[] {
  if (lineLengths.length === 0 || lineLengths.some((lineLength) => lineLength <= 0)) throw new RangeError(`Lines need room for text: ${lineLengths.join(', ')}`);
  const words = text.split(/\s+/).filter(Boolean);
  for (let scale = 1; ; scale += 0.05) {
    const lines = lineLengths.map(() => '');
    let lineIndex = 0;
    for (const word of words) {
      let lineLength = lineLengths.at(lineIndex);
      while (lineLength != null && `${lines[lineIndex]} ${word}`.trim().length > lineLength * scale) {
        lineIndex++;
        lineLength = lineLengths.at(lineIndex);
      }
      if (lineLength == null) break;
      lines[lineIndex] = `${lines[lineIndex]} ${word}`.trim();
    }
    if (lineIndex < lines.length) return lines;
  }
}

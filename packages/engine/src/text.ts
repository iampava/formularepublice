// Text helpers shared by the app, the importer and the forms. Nothing here knows about a particular PDF.

/** "Încălzire" -> "Incalzire": takes the accents off letters, so text can be compared or used in names that only allow plain letters. */
export const removeDiacritics = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '');

/** "Iași" -> "iasi", "Taxe locale (primărie)" -> "taxe-locale-primarie" */
export const convertToSlug = (name: string) => removeDiacritics(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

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

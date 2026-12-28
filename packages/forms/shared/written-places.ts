// Written fields named after their place on the PDF, for forms whose places have readable names like `owner_name`.
import { createWrittenField } from '@formulare/engine/kit';
import type { Data, Field, When } from '@formulare/engine/types';

/**
 * Writes a text on a place of the PDF. The key gets a prefix, so it never clashes with a question named like the place.
 * @param place the name of the place in layout.json
 * @param getText works out the text from the answers; `null` writes nothing
 */
export const createWrittenPlaceField = (place: string, getText: (data: Data) => string | null): Field =>
  createWrittenField(`written_${place}`, place, getText, { label: place });

/**
 * Underlines a printed word with long dashes: thicker than underscores, so they survive printing.
 * @param place the name of the place over the word in layout.json
 * @param wordWidth the width of the word, in points; a dash is 10.5 wide and shrinks to fit
 * @param when when the word applies and gets underlined
 */
export const createUnderlineField = (place: string, wordWidth: number, when: When): Field =>
  createWrittenPlaceField(place, (data) => (when(data) ? '—'.repeat(Math.ceil(wordWidth / 10.5)) : null));

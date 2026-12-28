// Text helpers shared by every package: the website, the server, the engine and the importer.

/** "Încălzire" -> "Incalzire": takes the accents off letters, so text can be compared or used in names that only allow plain letters. */
export const removeDiacritics = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '');

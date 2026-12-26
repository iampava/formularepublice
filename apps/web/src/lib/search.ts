import { removeDiacritics } from '@formulare/common/text';
import type { Meta } from '@formulare/engine/types';

/** The cities we collect local forms for, largest first. */
export const CITIES = ['București', 'Cluj-Napoca', 'Iași', 'Constanța', 'Timișoara'];

export interface Filter { query: string; city: string; institution: string }
export type Listed = Pick<Meta, 'title' | 'description' | 'institution' | 'keywords' | 'cities'>;

/**
 * Whether a form is shown for the chosen filters. A chosen city keeps the nationwide forms: people there need those too.
 */
export function isListed(
  /** The form to check. */
  form: Listed,
  /** What the user typed and chose. */
  { query, city, institution }: Filter,
): boolean {
  return (!institution || form.institution === institution)
    && (!city || form.cities.length === 0 || form.cities.includes(city))
    && matches(query, form.title, form.description, form.institution, form.keywords, ...form.cities);
}

/** Checks that every typed word appears somewhere in the texts. */
function matches(
  /** What the user typed in the search box. */
  query: string,
  /** The texts to search, such as the title and the description of a form. */
  ...texts: string[]
): boolean {
  const searchedText = normalizeText(texts.join(' '));
  return normalizeText(query).split(/\s+/).every((word) => searchedText.includes(word));
}

/** "Încălzire" and "incalzire" are the same to someone typing on a phone. */
function normalizeText(
  /** The text to compare. */
  text: string,
): string {
  return removeDiacritics(text).toLowerCase();
}

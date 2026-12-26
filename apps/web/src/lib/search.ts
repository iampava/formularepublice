import { removeDiacritics } from '@formulare/engine/text';
import type { Meta } from '@formulare/engine/types';

/** The cities we collect local forms for, largest first. */
export const CITIES = ['București', 'Cluj-Napoca', 'Iași', 'Constanța', 'Timișoara'];

/** "Încălzire" and "incalzire" are the same to someone typing on a phone. */
const normalizeText = (text: string) => removeDiacritics(text).toLowerCase();

export interface Filter { query: string; city: string; institution: string }
export type Listed = Pick<Meta, 'title' | 'description' | 'institution' | 'keywords'> & { cities?: string[] };

/** A chosen city keeps the nationwide forms: people there need those too. */
export const isListed = (form: Listed, { query, city, institution }: Filter) =>
  (!institution || form.institution === institution)
  && (!city || !form.cities?.length || form.cities.includes(city))
  && matches(query, form.title, form.description, form.institution, form.keywords, ...(form.cities ?? []));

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

import { convertToSlug } from '@formulare/engine/text';

export const homePath = '/';
export const formsPath = '/formulare/';
export const suggestFormPath = `${homePath}#propune`;
export const privacyPath = '/confidentialitate/';
export const aboutPath = '/despre-proiect/';
export const suggestionsApiPath = '/api/suggestions';
export const repository = 'https://github.com/iampava/formularepublice';
/** The last part of the path of the page where a form is filled in, apart from the page that describes it. */
export const formFillSegment = 'completare/';

/**
 * The address of the page that describes a form.
 */
export function getFormPath(
  /** The form's slug, from its meta.json. */
  slug: string,
): string {
  return `${formsPath}${slug}/`;
}

/**
 * The address of the page where a form is filled in.
 */
export function getFormFillPath(
  /** The form's slug, from its meta.json. */
  slug: string,
): string {
  return `${getFormPath(slug)}${formFillSegment}`;
}

/**
 * The address of the page that lists a city's forms.
 */
export function getCityPath(
  /** The city, as written in meta.json. */
  city: string,
): string {
  return `/orase/${convertToSlug(city)}/`;
}

/**
 * The address of the page that lists an institution's forms.
 */
export function getInstitutionPath(
  /** The institution, as written in meta.json. */
  institution: string,
): string {
  return `/institutii/${convertToSlug(institution)}/`;
}

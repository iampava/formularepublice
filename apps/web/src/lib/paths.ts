export const homePath = '/';
export const privacyPath = '/confidentialitate/';
export const repository = 'https://github.com/iampava/formularepublice';

/**
 * The address of a form's page.
 */
export function getFormPath(
  /** The form's slug, from its meta.json. */
  slug: string,
): string {
  return `/formulare/${slug}/`;
}

/**
 * A name as it appears in an address: "Iași" -> "iasi", "Taxe locale (primărie)" -> "taxe-locale-primarie".
 */
export function convertToSlug(
  /** The name to convert. */
  name: string,
): string {
  return name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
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

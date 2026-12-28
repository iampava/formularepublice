import { convertToSlug } from '@formulare/engine/text';

export const homePath = '/';
export const formsPath = '/formulare/';
export const suggestFormPath = `${homePath}#propune`;
export const privacyPath = '/confidentialitate/';
export const aboutPath = '/despre-proiect/';
export const repository = 'https://github.com/iampava/formularepublice';
export const getFormPath = (slug: string) => `${formsPath}${slug}/`;
/** The page where a form is filled in, apart from the page that describes it. */
export const getFormFillPath = (slug: string) => `${getFormPath(slug)}completare/`;
export const getCityPath = (city: string) => `/orase/${convertToSlug(city)}/`;
export const getInstitutionPath = (institution: string) => `/institutii/${convertToSlug(institution)}/`;

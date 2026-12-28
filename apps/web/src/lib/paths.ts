import { convertToSlug } from '@formulare/engine/text';

export const homePath = '/';
export const formsPath = '/formulare/';
export const suggestFormPath = `${homePath}#propune`;
export const privacyPath = '/confidentialitate/';
export const aboutPath = '/despre-proiect/';
export const suggestionsApiPath = '/api/suggestions';
export const repository = 'https://github.com/iampava/formularepublice';
export const getFormPath = (slug: string) => `${formsPath}${slug}/`;
/** The last part of the path of the page where a form is filled in, apart from the page that describes it. */
export const formFillSegment = 'completare/';
export const getFormFillPath = (slug: string) => `${getFormPath(slug)}${formFillSegment}`;
export const getCityPath = (city: string) => `/orase/${convertToSlug(city)}/`;
export const getInstitutionPath = (institution: string) => `/institutii/${convertToSlug(institution)}/`;

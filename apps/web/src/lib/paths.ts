import { convertToSlug } from '@formulare/engine/text';

export const homePath = '/';
export const formsPath = '/formulare/';
export const suggestFormPath = '/#propune';
export const privacyPath = '/confidentialitate/';
export const repository = 'https://github.com/iampava/formularepublice';
export const getFormPath = (slug: string) => `/formulare/${slug}/`;
export const getCityPath = (city: string) => `/orase/${convertToSlug(city)}/`;
export const getInstitutionPath = (institution: string) => `/institutii/${convertToSlug(institution)}/`;

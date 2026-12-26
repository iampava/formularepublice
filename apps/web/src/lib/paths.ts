export const homePath = '/';
export const privacyPath = '/confidentialitate/';
export const repository = 'https://github.com/iampava/formularepublice';
export const getFormPath = (slug: string) => `/formulare/${slug}/`;
/** "Iași" -> "iasi", "Taxe locale (primărie)" -> "taxe-locale-primarie" */
export const convertToSlug = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const getCityPath = (city: string) => `/orase/${convertToSlug(city)}/`;
export const getInstitutionPath = (institution: string) => `/institutii/${convertToSlug(institution)}/`;

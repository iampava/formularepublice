export const homePath = '/';
export const privacyPath = '/confidentialitate/';
export const repository = 'https://github.com/iampava/formularepublice';
export const formPath = (slug: string) => `/formulare/${slug}/`;
/** "Iași" -> "iasi", "Taxe locale (primărie)" -> "taxe-locale-primarie" */
export const toSlug = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const cityPath = (city: string) => `/orase/${toSlug(city)}/`;
export const institutionPath = (institution: string) => `/institutii/${toSlug(institution)}/`;

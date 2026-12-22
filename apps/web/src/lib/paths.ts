const base = import.meta.env.BASE_URL.replace(/\/$/, '');

export const homePath = `${base}/`;
export const privacyPath = `${base}/confidentialitate/`;
export const repository = 'https://github.com/iampava/formularepublice';
export const formPath = (slug: string) => `${base}/formulare/${slug}/`;
/** "Iași" -> "iasi", "Taxe locale (primărie)" -> "taxe-locale-primarie" */
export const toSlug = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const cityPath = (city: string) => `${base}/orase/${toSlug(city)}/`;
export const institutionPath = (institution: string) => `${base}/institutii/${toSlug(institution)}/`;

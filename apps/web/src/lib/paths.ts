const base = import.meta.env.BASE_URL.replace(/\/$/, '');

export const homePath = `${base}/`;
export const formPath = (slug: string) => `${base}/formulare/${slug}/`;

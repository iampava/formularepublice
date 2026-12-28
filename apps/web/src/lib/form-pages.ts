import { catalog } from '@formulare/forms';

/** One page per form in the catalog, for each route that has a page per form, so they all cover the same forms. */
export const getFormStaticPaths = () => catalog.map((entry) => ({ params: { slug: entry.slug }, props: { entry } }));

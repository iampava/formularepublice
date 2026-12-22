import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

// Override SITE_URL and BASE_PATH only when the site lives elsewhere, e.g. in a sub-folder on GitHub Pages.
export default defineConfig({
  site: process.env.SITE_URL ?? 'https://formularepublice.ro',
  base: process.env.BASE_PATH ?? '/',
  integrations: [react(), sitemap()],
  vite: { plugins: [tailwindcss()] },
});

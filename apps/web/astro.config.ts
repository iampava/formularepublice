import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

// SITE_URL and BASE_PATH are only needed when the site lives in a sub-folder, e.g. on GitHub Pages.
export default defineConfig({
  site: process.env.SITE_URL,
  base: process.env.BASE_PATH ?? '/',
  integrations: [react()],
  vite: { plugins: [tailwindcss()] },
});

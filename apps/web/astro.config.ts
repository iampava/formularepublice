import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://formularepublice.ro',
  // The pages that fill a form in are noindex: their form's page is the one to find.
  integrations: [react(), sitemap({ filter: (pageUrl) => !pageUrl.endsWith('/completare/') })],
  vite: { plugins: [tailwindcss()] },
});

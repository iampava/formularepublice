import type { APIRoute } from 'astro';
import { homePath } from '@/lib/paths';

export const GET: APIRoute = ({ site }) => new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL(`${homePath}sitemap-index.xml`, site)}\n`);

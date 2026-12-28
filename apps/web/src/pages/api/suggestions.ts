// The only page the server runs on each request; on Vercel it becomes a function. Every other page is built ahead of time.
import type { APIRoute } from 'astro';
import { createDatabaseClient } from '@/lib/database';
import { envServer } from '@/lib/env-server';
import { saveSuggestionFromRequest } from '@/lib/suggestions-api';

export const prerender = false;

// Opened once per function instance: a Vercel instance serves many requests, and they share this pool.
const databaseClient = createDatabaseClient(envServer.DATABASE_URL);

export const POST: APIRoute = ({ request }) => saveSuggestionFromRequest(request, databaseClient);

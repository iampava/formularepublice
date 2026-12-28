# Formulare Publice

Fill in official government forms in a simple, user friendly web interface instead of having to print them and fill them by hand. 100% private, your data doesn't leave the browser.

## Packages

| Path | What it does |
| --- | --- |
| `apps/web` | The website: Astro, React, React Hook Form, Tailwind, shadcn/ui. Deployed on Vercel, with `/api/suggestions` as its one server route |
| `packages/forms` | One folder per form: the blank PDF, where answers go on it, and the questions |
| `packages/engine` | Form logic and PDF writing, shared by all forms. No UI |
| `packages/importer` | Turns a blank PDF into a new folder in `packages/forms` |
| `packages/common` | Code the browser and the server share, like the rules for a suggestion and the questions that keep bots out |

## Getting started

```bash
pnpm install
```

```bash
pnpm dev
```

`pnpm test`, `pnpm typecheck`, `pnpm lint` and `pnpm build` check everything.

## Deploying

The site is deployed on Vercel with `@astrojs/vercel`. Every page is built ahead of time; only `POST /api/suggestions` (the "suggest a form" box) runs as a Vercel function. It checks a suggestion with the same rules as the browser, human check question included, and stores it.

The database is Postgres hosted on Supabase, reached through Prisma. The Supabase client is not used. Vercel builds with `apps/web/scripts/vercel-build.ts` (set in `apps/web/vercel.json`, so the Vercel project's root directory must be `apps/web`). Every deploy runs `prisma migrate deploy` on its environment's database before `astro build`, and a failed migration stops the deploy. Give preview deploys their own database (another Supabase project, or Supabase branching), or the migrations of unmerged branches reach production.

Environment variables, all required and all checked in `apps/web/src/lib/env-server.ts`. Set both on Vercel for every environment, each pointing at that environment's database; a build that misses one fails before anything is built.

- `DATABASE_URL`: the connection the site uses. On Supabase, the transaction pooler (port 6543).
- `DIRECT_URL`: the connection migrations use. On Supabase, the session pooler or the direct connection (port 5432).

To change the tables, edit `apps/web/prisma/schema.prisma` and run `pnpm --filter @formulare/web exec prisma migrate dev --name <what changed>` against a development database. The tests run against PGlite, a real Postgres in WebAssembly, so they need no database server.

## Adding a form

See [docs/adding-a-form.md](docs/adding-a-form.md).

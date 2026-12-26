# Formulare Publice

Fill in official government forms in a simple, user friendly web interface instead of having to print them and fill them by hand. 100% private, your data doesn't leave the browser.

## Packages

| Path | What it does |
| --- | --- |
| `apps/web` | The website: Astro, React, React Hook Form, Tailwind, shadcn/ui |
| `packages/forms` | One folder per form: the blank PDF, where answers go on it, and the questions |
| `packages/engine` | Form logic and PDF writing, shared by all forms. No UI |
| `packages/importer` | Turns a blank PDF into a new folder in `packages/forms`; `pnpm inspect-forms` shows where every form writes on its PDF |

## Getting started

```bash
pnpm install
```

```bash
pnpm dev
```

`pnpm test`, `pnpm typecheck` and `pnpm build` check everything. The built site is in `apps/web/dist` and can be hosted on any static file server.

Optional build setting, as an environment variable:

- `PUBLIC_SUGGEST_ENDPOINT`: where the "suggest a form" box sends its JSON (for example a Formspree address). Without it, the box tells visitors that suggestions are not active yet.

## Adding a form

See [docs/adding-a-form.md](docs/adding-a-form.md).

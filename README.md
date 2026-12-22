# Formulare Publice

[formularepublice.ro](https://formularepublice.ro): a static website that makes Romanian government forms easy to fill in. People answer simple questions; the site writes
the answers onto the official PDF, ready to print and sign. Everything happens in the browser: answers are never sent
anywhere and are only kept while the tab is open (`sessionStorage`).

The site is in Romanian. Everything else in this repository (code, comments, docs) is in English.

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

`pnpm test`, `pnpm typecheck` and `pnpm build` check everything. The built site is in `apps/web/dist` and can be hosted on
any static file server.

Build settings, all optional, as environment variables:

- `PUBLIC_SUGGEST_ENDPOINT`: where the "suggest a form" box sends its JSON (for example a Formspree address). Without it,
  the box tells visitors that suggestions are not active yet.
- `SITE_URL` and `BASE_PATH`: only when the site is not at the root of formularepublice.ro, for example `BASE_PATH=/formulare-romania`.

## Pages and search engines

Everything a search engine needs is in the static HTML. Per form: `/formulare/<slug>/`, with texts from `meta.json` (`seoTitle`,
`about`, `faq`) and from the form definition. Also `/orase/<city>/`, `/institutii/<institution>/`, `sitemap-index.xml`,
`robots.txt` and a sharing picture per form. All of it follows from the folders in `packages/forms`; nothing to register.

## Adding a form

See [docs/adding-a-form.md](docs/adding-a-form.md).

## License

[Apache 2.0 with the Commons Clause](LICENSE): free to use, change and share, also inside a company, but not to sell, and that
includes paid hosting or support. This makes the code source-available, not open source in the strict sense.

Not covered by it: the official PDFs in `packages/forms/forms` (and the previews made from them), which belong to the
institutions that published them; the font in `packages/engine/assets`, under the SIL Open Font License; the interface components
based on [shadcn/ui](https://ui.shadcn.com), under the MIT license; and the npm dependencies.

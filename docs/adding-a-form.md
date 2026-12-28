# Adding a form

The quick way: `pnpm import-form form.pdf --source "where it comes from"`, or give the PDF to Claude Code in this repository and say
"add this form". Both follow this guide (see `.claude/skills/add-form/`). The first needs Claude Code installed; add `--analyze-only`
to only measure the PDF.

Create `packages/forms/forms/<id>/` with these files. Nothing else needs changing: the home page and tests find it by itself.

| File | What it is |
| --- | --- |
| `template.pdf` | the official blank PDF, unmodified |
| `layout.json` | where each answer goes on it |
| `form.ts` | questions, conditions, and which layout place each answer goes to |
| `meta.json` | `slug` (page address, Romanian), `title`, `description`, `institution`, `cities` (empty if valid nationwide), `keywords` (other words people search for), `source` (which official version, with order number/year), `sourceUrl` (the page on the institution's own site where the blank form is published, or the file itself if no page lists it), and for the form's page and search engines: `seoTitle`, `about`, `faq` |
| `form.test.ts` | tests for this form's own rules |
| `preview.webp` | picture of the first page, shown in the list of forms; `pnpm preview-form <id>` makes it |

`packages/forms/forms/child-raising-allowance/` is the reference example. Types are documented in `packages/engine/src/types.ts`. Shared pieces:

- `packages/engine/src/kit.ts`: field builders (`createWrittenField` for text worked out from the answers), conditions (`is`, `isFilled`, `has`, `isInBucharest`), and lists such as counties and identity papers;
- `packages/engine/src/text.ts` and `dates.ts`: joining parts and names, splitting text over printed lines, today's date and date parts;
- `packages/forms/shared/`: pieces for papers whose places follow a naming convention, such as one-line addresses and underlined words. `createWrittenPlaceField` writes on a place by its name alone, with the key `written_<place>`, so it never clashes with a question named like the place.

What forms share goes in one of the places above, not in a form's folder. The exception is a family of forms built from one model, like the building-tax declarations or the two Cluj parking subscriptions: their common code stays in the folder of the first of them.

Text the visitor reads is Romanian. Everything else is English: folder names, question keys, option values, comments, tests.

## 1. Template and layout

```bash
pnpm import-form form.pdf --analyze-only
```

writes to `.import/<file name>/` (not committed):

- `layout.json`: a draft of every place to fill in, in reading order, measured from the printed boxes (input fields in PDFs are often misplaced);
- `inventory.md`: the same places with kind, number of boxes and nearest label;
- `page-<n>.png`: the pages with every place numbered. Compare these with the inventory first.

Copy `template.pdf` and `layout.json` to the form's folder. Give the places descriptive names, delete what isn't a place, and add what is missing.
The analysis can't know about big empty text areas, blanks without a line or box, or tables drawn with characters; on scanned pages it also mistakes some print for places.

PDFs that can't be used are refused with an explanation. The common one is XFA ("Please wait..."): find the flat version, usually the annex of the order that approved the form.

Coordinates are points from the bottom-left corner; `page` starts at 0. `{page, x, y, w}` is a line of text (y = the printed line),
`cells: n` puts one character per box, `size` caps the text size for low rows, `{page, check: [centreX, centreY, halfSize]}` is a tick box. To read off coordinates:

```bash
pnpm render-pdf template.pdf --page 2 --crop 50,600,300,700 --grid
```

Printed boxes can outnumber the characters that belong in them (a CNP has 13 digits even where 14 boxes are drawn): then use only as many as needed, from the left.

Check with every place filled in, and look up close at `.import/<id>/filled.pdf` and `filled-<n>.png`:

```bash
pnpm preview-form <id>
```

## 2. Questions: simpler than the paper

This is the point of the project. A form that merely mirrors the paper is not done.

- One topic per screen, about 1–8 fields, titled with a plain question ("Unde locuiți?"). Group screens with `group`.
- Everyday Romanian with correct diacritics (ș, ț), polite "dvs.". If the paper's term matters, mention it in a hint.
- Never ask for something you can work out (`derive`, `mirror`) or suggest (`fills`): bank from IBAN, same address, surname.
- Fold rare Nu/Da questions into one "Se aplică ceva din listă?" checklist with an exclusive "Nimic din listă" (`createFieldFromList`).
- Only what is truly mandatory gets `req`. Hide what doesn't apply (`show`).
- These are legal declarations: never pre-answer a declaration. Until the user answers, nothing gets ticked.
- Don't invent rules, deadlines, amounts or legal advice. Say only what the form or an official source says.
- In `meta.json`, describe only what this form covers. No "for X there is another request": what the form doesn't hold isn't our business.
- Leave blank what the institution fills in, and list it in `unused`.

## 3. Check

`pnpm test`, `pnpm typecheck`, `pnpm lint` and `pnpm build`, then complete the form in a real browser as a typical person would, download the PDF and look at every page.
Use made-up data only.

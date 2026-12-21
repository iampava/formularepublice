# Adding a form

Create `packages/forms/forms/<id>/` with these files. Nothing else needs changing: the home page and tests find it by itself.

| File | What it is |
| --- | --- |
| `template.pdf` | the official blank PDF, unmodified |
| `layout.json` | where each answer goes on it |
| `form.ts` | questions, conditions, and which layout place each answer goes to |
| `meta.json` | `slug` (page address, Romanian), `title`, `description`, `institution`, `source` (which official version, with order number/year) |
| `form.test.ts` | tests for this form's own rules |
| `preview.webp` | optional: picture of the first page, about 640 px wide, shown in the list of forms |

`packages/forms/forms/child-raising-allowance/` is the reference example. Shared pieces are in `packages/engine/src/kit.ts`; types are documented in `packages/engine/src/types.ts`.

Text the visitor reads is Romanian. Everything else is English: folder names, question keys, option values, comments, tests.

## 1. Template and layout

Look at every page first (`pdftoppm -r 100 -png`).

- **PDF with fields** (`pdfinfo` says `Form: AcroForm`): `python3 packages/importer/tools/build_layout.py template.pdf > layout.json` measures the printed boxes.
- **Flat PDF**: write `layout.json` by hand, with descriptive names. `python3 packages/importer/tools/grid.py template.pdf <page> out.png [crop]` shows coordinates.
- **XFA / "Please wait..." PDF**: not usable. Find the flat version, usually the annex of the order that approved the form.

Coordinates are points from the bottom-left corner; `page` starts at 0. `{page, x, y, w}` is a line of text (y = the printed line),
`cells: n` puts one character per box, `{page, check: [centreX, centreY, halfSize]}` is a tick box.

Check with every place filled in, and look at the result up close:

```bash
FORM=<id> OUT=<dir> pnpm --filter @formulare/importer preview
```

## 2. Questions: simpler than the paper

This is the point of the project. A form that merely mirrors the paper is not done.

- One topic per screen, about 1–8 fields, titled with a plain question ("Unde locuiți?"). Group screens with `group`.
- Everyday Romanian with correct diacritics (ș, ț), polite "dvs.". If the paper's term matters, mention it in a hint.
- Never ask for something you can work out (`derive`, `mirror`) or suggest (`fills`): bank from IBAN, same address, surname.
- Fold rare Nu/Da questions into one "Se aplică ceva din listă?" checklist with an exclusive "Nimic din listă" (`fromList`).
- Only what is truly mandatory gets `req`. Hide what doesn't apply (`show`).
- These are legal declarations: never pre-answer a declaration. Until the user answers, nothing gets ticked.
- Don't invent rules, deadlines, amounts or legal advice. Say only what the form or an official source says.
- Leave blank what the institution fills in, and list it in `unused`.

## 3. Check

`pnpm test`, `pnpm typecheck` and `pnpm build`, then complete the form in a real browser as a typical person would, download the PDF and look at every page.
Use made-up data only.

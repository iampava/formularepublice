# Adding a form

The quick way: `pnpm import-form form.pdf --source "where it comes from"`, or give the PDF to Claude Code in this repository and say
"add this form". Both follow this guide (see `.claude/skills/add-form/`). The first needs Claude Code installed; add `--analyze-only`
to only measure the PDF.

Create `packages/forms/forms/<id>/` with these files. Nothing else needs changing: the home page and tests find it by itself.

| File | What it is |
| --- | --- |
| `template.pdf` | the official blank PDF, unmodified |
| `layout.json` | where each answer goes on it |
| `form.json` | the form spec: questions, conditions, what goes where on the paper, papers to attach and what to do after |
| `meta.json` | `slug` (page address, Romanian), `title`, `description`, `institution`, `cities` (empty if valid nationwide), `keywords` (other words people search for), `source` (which official version, with order number/year), `sourceUrl` (the page on the institution's own site where the blank form is published, or the file itself if no page lists it), and for search engines: `seoTitle` |
| `form.test.ts` | tests for this form's own rules; it loads the form with `loadForm('<id>')` |
| `preview.webp` | picture of the first page, shown in the list of forms; `pnpm preview-form <id>` makes it |

A form is plain JSON, checked when it is loaded: the format is `packages/engine/src/form-spec.ts`, where every field is documented.
`packages/forms/forms/cluj-parking-subscription/` is a short example; `child-raising-allowance/` and `minimum-income-heating/` show most of what the spec can do.

- Anything that depends on the answers is an expression, in JSON Logic with the arguments always in a list: `{ "var": ["tenure"] }`,
  `{ "===": [{ "var": ["reply"] }, "email"] }`. The operations, with the few of our own (`filled`, `sum`, `formatDate`, `match`,
  `fillLines`, `bankFromIban`, `birthDateFromCnp`…), are listed in `expressionSchema`. A form is refused when it loads if it reads a key that is
  neither a question nor a calculation, if an answer ends up depending on itself, if two fields share a key, or if it has not exactly one `final` step.
- `var` reads answers as they end up on the paper: a hidden question gives `null`, and a question filled in automatically gives what was filled in.
- `calculations` names values worked out once and read with `var`, like a full name or whether an address is in Bucharest.
- `calculate: { "when", "value" }` fills in a question instead of asking it, for as long as `when` holds: the same address as the applicant, the bank from the IBAN.
- `printed` puts on the paper what no question asks: dates split into boxes, names joined into one line, totals, boxes ticked on their own, words underlined.
  Never add a hidden question for this.
- `pdf` and `tick` always name a place in `layout.json`. A place the template has no input for is added to `layout.json`, never written as a position in form.json.
- `width` is in columns out of 6.
- Only add an operation to the spec when a form needs it, with tests. Every `if` chain in `expression.ts` ends in `satisfies never`, so the compiler shows every place a new one must be handled.

Every form is independent: nothing is shared or imported between forms, even when parts are the same. A form.json repeats what it needs.
Where a form came from goes in the `source` of meta.json; JSON has no comments.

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
- Never ask for something you can work out (`calculate`, `printed`) or suggest (`fills`): bank from IBAN, same address, surname.
- Fold rare Nu/Da questions into one "Se aplică ceva din listă?" checklist with an exclusive "Nimic din listă" (`"exclusive": true`), and tick the paper's Nu/Da boxes from it in `printed`, only once the list is answered.
- Only what is truly mandatory gets `required`. Hide what doesn't apply (`show`).
- These are legal declarations: never pre-answer a declaration. Until the user answers, nothing gets ticked.
- Don't invent rules, deadlines, amounts or legal advice. Say only what the form or an official source says.
- In `meta.json`, describe only what this form covers. No "for X there is another request": what the form doesn't hold isn't our business.
- Leave blank what the institution fills in, and list it in `unused`.

## 3. Check

`pnpm test`, `pnpm typecheck`, `pnpm lint` and `pnpm build`, then complete the form in a real browser as a typical person would, download the PDF and look at every page.
Use made-up data only.

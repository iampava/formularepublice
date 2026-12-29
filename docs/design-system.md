# Design system

What the site's parts look like, and what each look means. The values live in `apps/web/src/styles/global.css` (tokens and
utilities) and `apps/web/src/components/ui/` (controls). Pages and components use those and do not restyle them: if a call site needs
to change a control's height, corners, padding or colour, the system is missing something, so add it there.

## The ideas behind it

- **It looks like what it does** (*The Design of Everyday Things*). A border means "yours to fill in", a full pill means "press me", an
  underline means "takes you somewhere". Nothing else gets those looks.
- **Same job, same look** (*Don't Make Me Think*). Someone who has answered one question knows how to answer all of them.
- **One next step.** A screen has one filled blue button. Whatever else can be pressed is quieter.
- **The whole thing is the target.** A tick box's card is clickable, not just the box.
- **Say what happened, where it happened.** An error marks the control's border and stands right under it. Colour never says it alone.

## Surfaces

| Utility | Looks like | Use it for |
| --- | --- | --- |
| `control` | grey fill, 1px `input` border | what the visitor answers with: `Input`, `NativeSelect`, a card with a radio or tick box |
| `panel` | 24px corners, 24px padding (32px from `sm`), a fill and no border | content set apart from the page |
| `notice` | 16px corners, 16 × 12px padding, a tint | one short message next to what it is about |
| `band` | 32px corners, edge to edge on phones | a full-width coloured part of a page |
| `on-primary` | the primary blue, white text | goes with `panel` or `band`; it also turns the focus mark white |

Fills: `muted` for a resting surface, `secondary` for hover, selected and informative ones, `destructive/8` for errors, `orange/10` for
unfinished work.

Borders: `input` for anything that can be operated (at least 3:1 against every fill it sits on), `border` only for lines that separate.
A chosen card gets a 2px `ink` border, drawn inside so nothing moves.

## Light and dark

The theme follows the visitor's system unless they choose one with `ThemeSwitch`, which puts `data-theme` on `<html>`
(`apps/web/src/lib/theme.ts`). The `dark` variant in `global.css` covers both cases, so never write `prefers-color-scheme` in a style.
Both sets of colours are in `global.css`, so a component that uses the tokens works in both without knowing about it. Avoid `dark:`, and literal colours except
on things that are the same in both: paper, and what sits on the primary blue.

- `primary` is a fill, with white on it. `ink` is the same blue as a letter or a line: links, icons, the border of what is chosen.
  They are one colour in the light theme and two in the dark one, so using the wrong one only shows at night.
- Paper stays white in the dark (`paper` dims it a little), because the real one is.
- A new or changed colour needs 4.5:1 for text and 3:1 for borders and icons, in both themes and on every fill it sits on.
- The two `theme-color` values in `Base.astro` repeat `--background`. Change them together.

## Corners

Tailwind's own radii are cleared, so only these exist. The larger the thing, the larger its corners.

| Class | Size | For |
| --- | --- | --- |
| `rounded-sm` | 4px | tick boxes, sheets of paper (`paper` has it built in) |
| `rounded-md` | 8px | items inside a control or a menu |
| `rounded-lg` | 16px | controls, notices, menus |
| `rounded-xl` | 24px | panels and form cards |
| `rounded-2xl` | 32px | bands |
| `rounded-full` | | buttons, progress bars, number badges |

## Space

Things that belong together sit closer than things that don't, so each level is clearly larger than the one inside it.

| Between | Space |
| --- | --- |
| a label, its control, its hint and its error | 8px (`gap-2`) |
| an icon and its text, answers of one question | 8–12px (`gap-2`, `gap-3`) |
| a title and the line under it | 16px (`mt-4`) |
| questions, cards in a grid | 24px (`gap-6`) |
| the title block and the content | 32px (`mt-8`) |
| sections of a screen | 48px (`gap-12`) |
| parts of a page | 64px, 96px from `sm` (`page-section`) |

Use the steps 1, 2, 3, 4, 6, 8, 12, 16 and 24. The side gutter is 20px and comes from `page-container`; `page-top` is the space above a
page's title. Exceptions are optical: `mt-0.5` to line an icon up with its first line of text, a negative margin that cancels a
control's own padding so its text lines up with the column.

A hint stands above a group of answers, where it is read before choosing, and below a single input, so inputs side by side line up.

## Type

Bricolage Grotesque for headings, Inter for everything else.

| Text | Size |
| --- | --- |
| a page's title, and the parts of the home page | 36px, 48px from `sm`, bold (the home page's own title is larger) |
| a section's heading (`section-title`) and a form card's title | 24px, bold |
| a heading between questions | 20px, semibold |
| the line under a page's title, answers, main buttons | 18px or 20px |
| labels, hints, errors and other text | 16px |
| breadcrumbs, footer and the names of a form's stages | 14px |

14px is only for finding one's way around. What someone needs in order to answer is never smaller than 16px.

## Icons

Lucide, 20px (`size-5`) next to text, 24px in an `lg` button and the menu button. An icon next to text is decoration for screen
readers, so it is `aria-hidden`; one without text needs an `aria-label`.

- Arrow right: moves forward. On every button or card that leads to the next step. Arrow left: goes back.
- `CircleAlert`: something is wrong. `FieldError` has it built in; put it on any other error.
- `Sun`, `Moon`, `Monitor`: the light, dark and system themes.
- `Info`: worth knowing, nothing is wrong.
- Chevron: opens a list, in the full `muted-foreground`.

Links that open a new tab have no icon.

## Buttons and links

`Button`, or `buttonVariants()` on an `<a>` in an `.astro` file.

| Variant | For |
| --- | --- |
| `default` | the one next step |
| `inverse` | the same, on `on-primary` |
| `secondary`, `outline` | another thing you can do here |
| `ghost` | going back |

Sizes: `default` (56px), `lg` (64px, the button a whole page leads to), `quiet` (56px with smaller text, so it can share a row).

`text-link` for links and buttons that read as links; `text-link-quiet` in fine print and on blue. Navigation (header, breadcrumbs,
footer) is underlined on hover only, because its place already says what it is.

Targets are at least 44px high (`min-h-11`), except links inside a sentence, breadcrumbs and the progress bars (at least 24px).

## Focus

One rule in `global.css` marks everything that takes focus. Don't add `outline-none` or a `ring` to a control. `on-primary` changes the
colour through `--ring`; a new dark surface has to do the same.

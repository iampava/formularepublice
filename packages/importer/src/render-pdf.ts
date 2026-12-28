// pnpm render-pdf <file.pdf> [--page n] [--crop x0,y0,x1,y1] [--grid] [--out dir]
// Page images. --grid draws coordinates (points, origin bottom-left, as in layout.json); --crop enlarges a part.
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { renderPages } from './analyze.ts';
import { fail, resolveUserPath } from './paths.ts';
import type { PageBox } from './pdf.ts';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { page: { type: 'string' }, crop: { type: 'string' }, grid: { type: 'boolean' }, out: { type: 'string' } } });
const crop = values.crop == null ? undefined : parseCropBox(values.crop);
const page = values.page ? Number(values.page) : undefined;
const [pdfArgument] = positionals;
if (positionals.length !== 1 || pdfArgument == null || crop === null || Number.isNaN(page)) {
  fail('Usage: pnpm render-pdf <file.pdf> [--page n] [--crop x0,y0,x1,y1] [--grid] [--out dir]');
}
const pdf = resolveUserPath(pdfArgument);
const prefix = `view${values.grid ? '-grid' : ''}${crop ? `-${crop.left}-${crop.bottom}-${crop.right}-${crop.top}` : ''}`;
for (const file of await renderPages(pdf, values.out ? resolveUserPath(values.out) : dirname(pdf), { prefix, page, crop, grid: values.grid })) console.log(file);

/** The part of a page typed as "x0,y0,x1,y1" in points, or null if that is not four numbers. */
function parseCropBox(
  /** What was typed after --crop. */
  cropText: string,
): PageBox | null {
  const cropNumbers = cropText.split(',').map(Number);
  if (cropNumbers.length !== 4 || cropNumbers.some(Number.isNaN)) return null;
  const [left, bottom, right, top] = cropNumbers;
  if (left == null || bottom == null || right == null || top == null) return null;
  return { left, bottom, right, top };
}

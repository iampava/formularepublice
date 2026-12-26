// pnpm render-pdf <file.pdf> [--page n] [--crop x0,y0,x1,y1] [--grid] [--out dir]
// Page images. --grid draws coordinates (points, origin bottom-left, as in layout.json); --crop enlarges a part.
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { renderPages } from './analyze.ts';
import { fail, resolveUserPath } from './paths.ts';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { page: { type: 'string' }, crop: { type: 'string' }, grid: { type: 'boolean' }, out: { type: 'string' } } });
const crop = values.crop?.split(',').map(Number);
const page = values.page ? Number(values.page) : undefined;
if (positionals.length !== 1 || (crop && (crop.length !== 4 || crop.some(Number.isNaN))) || Number.isNaN(page)) {
  fail('Usage: pnpm render-pdf <file.pdf> [--page n] [--crop x0,y0,x1,y1] [--grid] [--out dir]');
}
const pdf = resolveUserPath(positionals[0]);
const prefix = `view${values.grid ? '-grid' : ''}${crop ? `-${crop.join('-')}` : ''}`;
for (const file of await renderPages(pdf, values.out ? resolveUserPath(values.out) : dirname(pdf), { prefix, page, crop, grid: values.grid })) console.log(file);

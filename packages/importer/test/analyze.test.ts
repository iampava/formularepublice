import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { afterAll, describe, test } from 'vitest';
import { z } from 'zod';
import { layoutSchema } from '@formulare/engine/schemas';
import type { CheckSpot, TextSpot } from '@formulare/engine/types';
import { UnusablePdf, analyze, toLayout } from '../src/analyze.ts';
import { ROOT, formDir } from '../src/paths.ts';

const tmp = mkdtempSync(join(tmpdir(), 'importer-'));
afterAll(() => rmSync(tmp, { recursive: true }));

const middle = (s: TextSpot | CheckSpot) => ('check' in s ? s.check : [s.x + s.w / 2, s.y]);
const near = (actual: number, expected: number, tolerance: number, what: string) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual} instead of ${expected}`);

/** Compares with a layout checked by hand: every place found, right kind, right number of boxes, right position. */
async function compare(form: string, sameCells: (name: string) => boolean = () => true) {
  const truth = layoutSchema.parse(JSON.parse(readFileSync(join(formDir(form), 'layout.json'), 'utf8')));
  const found = Object.values(toLayout((await analyze(join(formDir(form), 'template.pdf'))).items));
  for (const [name, spot] of Object.entries(truth)) {
    const [x, y] = middle(spot);
    const distance = (f: TextSpot | CheckSpot) => Math.hypot((middle(f)[0] - x) / 3, middle(f)[1] - y);
    const best = found.filter((f) => f.page === spot.page && 'check' in f === 'check' in spot).sort((a, b) => distance(a) - distance(b))[0];
    assert.ok(best && distance(best) < 5, `${name} not found`);
    if ('check' in spot || 'check' in best) {
      near(middle(best)[0], x, 0.8, `${name} x`);
      near(middle(best)[1], y, 0.8, `${name} y`);
      continue;
    }
    near(best.y, spot.y, 1, `${name} y`);
    if (!sameCells(name)) continue;
    assert.equal(best.cells, spot.cells, `${name} boxes`);
    near(best.x, spot.x, spot.cells ? 0.7 : 3, `${name} x`);
    // Hand-measured dotted lines may stop earlier or later than the dots.
    near(best.w, spot.w, spot.cells ? 1 : 20, `${name} width`);
  }
}

describe('finds what was measured by hand', { timeout: 60_000 }, () => {
  test('open letter boxes, diamonds and hexagons, partly on scanned pages', () => compare('child-raising-allowance'));
  // Its CNP rows have 14 boxes on paper; the form uses the 13 a CNP needs.
  test('closed letter boxes', () => compare('state-child-allowance', (name) => !name.endsWith('.cnp')));
});

test('flat PDF with drawn and typed places', { timeout: 30_000 }, async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([400, 400]);
  const text = (s: string, x: number, y: number) => page.drawText(s, { x, y, size: 10, font });
  const line = (x0: number, y0: number, x1: number, y1: number, gray = 0, dashArray?: number[]) =>
    page.drawLine({ start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: 0.8, color: rgb(gray, gray, gray), dashArray });

  text('Nume', 20, 350);
  line(80, 350, 220, 350, 0.75);
  for (let i = 0; i <= 10; i++) line(80 + 14 * i, 350, 80 + 14 * i, 355, 0.75);
  page.drawRectangle({ x: 20, y: 320, width: 12, height: 12, borderWidth: 0.8, borderColor: rgb(0, 0, 0) });
  text('Da', 38, 322);
  text('Strada', 20, 290);
  line(80, 290, 200, 290, 0, [1, 2]);
  text('Bloc ______________', 20, 260);
  text('CNP |_|_|_|_|', 20, 230);
  text('|_| Nu', 20, 200);
  text('Telefon ....................', 20, 170);
  text('Underlined heading', 20, 140);
  line(20, 138.5, 110, 138.5);
  const file = join(tmp, 'flat.pdf');
  writeFileSync(file, await doc.save());

  const layout = toLayout((await analyze(file)).items) as Record<string, any>;
  assert.deepEqual(Object.keys(layout), ['p1_lastName', 'p1_yes', 'p1_street', 'p1_building', 'p1_cnp', 'p1_no', 'p1_phone']);
  assert.equal(layout.p1_lastName.cells, 10);
  near(layout.p1_lastName.x, 80, 0.3, 'boxes x');
  near(layout.p1_lastName.w, 140, 0.5, 'boxes width');
  near(layout.p1_yes.check[0], 26, 0.3, 'tick x');
  near(layout.p1_yes.check[1], 326, 0.3, 'tick y');
  near(layout.p1_street.w, 120, 2, 'dashed line width');
  assert.equal(layout.p1_cnp.cells, 4);
});

test('explains what to do when there is nothing to write on', async () => {
  const doc = await PDFDocument.create();
  doc.addPage();
  const file = join(tmp, 'empty.pdf');
  writeFileSync(file, await doc.save());
  await assert.rejects(analyze(file), UnusablePdf);
  writeFileSync(file, 'not a pdf');
  await assert.rejects(analyze(file), UnusablePdf);
});

describe('pnpm import-form', { timeout: 60_000 }, () => {
  const id = `test-${process.pid}`;
  const work = join(ROOT, '.import', id);
  afterAll(() => rmSync(work, { recursive: true, force: true }));
  const template = join(tmp, 'flat.pdf'); // written by the test above
  const run = (path: string, ...args: string[]) => spawnSync(process.execPath, [join(ROOT, 'packages/importer/src/import-form.ts'), template, '--id', id, ...args], {
    encoding: 'utf8', env: { ...process.env, INIT_CWD: tmp, PATH: path },
  });

  test('measures, then starts Claude Code with the skill and without bypassing permissions', () => {
    const stub = join(tmp, 'claude');
    writeFileSync(stub, `#!${process.execPath}\nconsole.log('ARGS ' + JSON.stringify(process.argv.slice(2)));\n`);
    chmodSync(stub, 0o755);
    const { stdout, status } = run(tmp + delimiter + dirname(process.execPath), '--source', 'HG 1/2020; $(touch x)');
    assert.equal(status, 0);
    for (const name of ['template.pdf', 'layout.json', 'inventory.md', 'page-1.png']) assert.ok(existsSync(join(work, name)), name);
    const args = z.array(z.string()).parse(JSON.parse(stdout.match(/^ARGS (.*)$/m)?.at(1) ?? 'null'));
    assert.equal(args[0], '-p');
    assert.match(args[1], /add-form skill/);
    assert.ok(args[1].includes(`.import/${id}/`) && args[1].includes('HG 1/2020; $(touch x)'));
    assert.equal(args[args.indexOf('--permission-mode') + 1], 'dontAsk');
    assert.ok(!args.some((a) => /dangerously|bypass/.test(a)));
  });

  test('without Claude Code it says what to do next', () => {
    const { stdout, status } = run('/nonexistent');
    assert.equal(status, 0);
    assert.match(stdout, /Claude Code is not installed/);
    assert.match(stdout, /open Claude Code in .* and paste:/);
  });
});

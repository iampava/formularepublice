import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { afterAll, describe, test } from 'vitest';
import { z } from 'zod';
import { checkSpotSchema, layoutSchema, textSpotSchema } from '@formulare/engine/schemas';
import type { CheckSpot, Layout, TextSpot } from '@formulare/engine/types';
import { UnusablePdf, analyze, writeAnalysis } from '../src/analyze.ts';
import { ROOT, getFormDir } from '../src/paths.ts';

const tmp = mkdtempSync(join(tmpdir(), 'importer-'));
afterAll(() => rmSync(tmp, { recursive: true }));

const getMiddle = (s: TextSpot | CheckSpot): [x: number, y: number] => {
  if (!('check' in s)) return [s.x + s.w / 2, s.y];
  const [checkX, checkY] = s.check;
  return [checkX, checkY];
};
/** Runs the analysis the way `pnpm import-form` does and reads back the layout.json it writes. */
async function measureLayout(
  /** The blank PDF to measure. */
  pdfPath: string,
): Promise<Layout> {
  const analysisDir = mkdtempSync(join(tmp, 'analysis-'));
  await writeAnalysis(pdfPath, analysisDir);
  return layoutSchema.parse(JSON.parse(readFileSync(join(analysisDir, 'layout.json'), 'utf8')));
}
const assertNear = (actual: number, expected: number, tolerance: number, what: string) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual} instead of ${expected}`);

/** Compares with a layout checked by hand: every place found, right kind, right number of boxes, right position. */
async function compare(
  /** The folder of the form in packages/forms/forms. */
  form: string,
  /** Whether the number of boxes of a place must match too. */
  sameCells: (name: string) => boolean = () => true,
  /** The places the analysis cannot find, measured by hand instead. */
  placedByHand: string[] = [],
) {
  const truth = layoutSchema.parse(JSON.parse(readFileSync(join(getFormDir(form), 'layout.json'), 'utf8')));
  const found = Object.values(await measureLayout(join(getFormDir(form), 'template.pdf')));
  for (const [name, spot] of Object.entries(truth)) {
    if (placedByHand.includes(name)) continue;
    const [x, y] = getMiddle(spot);
    const getDistance = (f: TextSpot | CheckSpot) => {
      const [middleX, middleY] = getMiddle(f);
      return Math.hypot((middleX - x) / 3, middleY - y);
    };
    const best = found.filter((f) => f.page === spot.page && 'check' in f === 'check' in spot).sort((a, b) => getDistance(a) - getDistance(b)).at(0);
    assert.ok(best && getDistance(best) < 5, `${name} not found`);
    if ('check' in spot || 'check' in best) {
      const [bestX, bestY] = getMiddle(best);
      assertNear(bestX, x, 0.8, `${name} x`);
      assertNear(bestY, y, 0.8, `${name} y`);
      continue;
    }
    assertNear(best.y, spot.y, 1, `${name} y`);
    if (!sameCells(name)) continue;
    assert.equal(best.cells, spot.cells, `${name} boxes`);
    assertNear(best.x, spot.x, spot.cells ? 0.7 : 3, `${name} x`);
    // Hand-measured dotted lines may stop earlier or later than the dots.
    assertNear(best.w, spot.w, spot.cells ? 1 : 20, `${name} width`);
  }
}

describe('finds what was measured by hand', { timeout: 60_000 }, () => {
  // The dotted line after "Altele" on page 4 has no input in the template and is too faint to be found.
  test('open letter boxes, diamonds and hexagons, partly on scanned pages', () => compare('child-raising-allowance', () => true, ['payment_other_line']));
  // Its CNP rows have 14 boxes on paper; the form uses the 13 a CNP needs.
  test('closed letter boxes', () => compare('state-child-allowance', (name) => !name.endsWith('.cnp')));
});

test('flat PDF with drawn and typed places', { timeout: 30_000 }, async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([400, 400]);
  const drawText = (s: string, x: number, y: number) => page.drawText(s, { x, y, size: 10, font });
  const drawLine = (x0: number, y0: number, x1: number, y1: number, gray = 0, dashArray?: number[]) =>
    page.drawLine({ start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: 0.8, color: rgb(gray, gray, gray), dashArray });

  drawText('Nume', 20, 350);
  drawLine(80, 350, 220, 350, 0.75);
  for (let i = 0; i <= 10; i++) drawLine(80 + 14 * i, 350, 80 + 14 * i, 355, 0.75);
  page.drawRectangle({ x: 20, y: 320, width: 12, height: 12, borderWidth: 0.8, borderColor: rgb(0, 0, 0) });
  drawText('Da', 38, 322);
  drawText('Strada', 20, 290);
  drawLine(80, 290, 200, 290, 0, [1, 2]);
  drawText('Bloc ______________', 20, 260);
  drawText('CNP |_|_|_|_|', 20, 230);
  drawText('|_| Nu', 20, 200);
  drawText('Telefon ....................', 20, 170);
  drawText('Underlined heading', 20, 140);
  drawLine(20, 138.5, 110, 138.5);
  const file = join(tmp, 'flat.pdf');
  writeFileSync(file, await doc.save());

  const layout = await measureLayout(file);
  assert.deepEqual(Object.keys(layout), ['p1_lastName', 'p1_yes', 'p1_street', 'p1_building', 'p1_cnp', 'p1_no', 'p1_phone']);
  const lastNameSpot = textSpotSchema.parse(layout.p1_lastName);
  assert.equal(lastNameSpot.cells, 10);
  assertNear(lastNameSpot.x, 80, 0.3, 'boxes x');
  assertNear(lastNameSpot.w, 140, 0.5, 'boxes width');
  const yesSpot = checkSpotSchema.parse(layout.p1_yes);
  const [tickX, tickY] = yesSpot.check;
  assertNear(tickX, 26, 0.3, 'tick x');
  assertNear(tickY, 326, 0.3, 'tick y');
  assertNear(textSpotSchema.parse(layout.p1_street).w, 120, 2, 'dashed line width');
  assert.equal(textSpotSchema.parse(layout.p1_cnp).cells, 4);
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
    const [firstArgument, prompt] = args;
    assert.equal(firstArgument, '-p');
    assert.ok(prompt != null, 'no prompt for Claude Code');
    assert.match(prompt, /add-form skill/);
    assert.ok(prompt.includes(`.import/${id}/`) && prompt.includes('HG 1/2020; $(touch x)'));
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

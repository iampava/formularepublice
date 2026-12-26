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
import { UnusablePdf, analyze, convertToLayout } from '../src/analyze.ts';
import { ROOT, getFormDir } from '../src/paths.ts';

const tempDir = mkdtempSync(join(tmpdir(), 'importer-'));
afterAll(() => rmSync(tempDir, { recursive: true }));

const getMiddle = (spot: TextSpot | CheckSpot) => ('check' in spot ? spot.check : [spot.x + spot.w / 2, spot.y]);
const assertNear = (actual: number, expected: number, tolerance: number, what: string) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual} instead of ${expected}`);

/**
 * Compares with a layout checked by hand: every place found, right kind, right number of boxes, right position.
 */
async function compareWithHandLayout(
  /** Id of a finished form whose layout.json was measured by hand. */
  formId: string,
  /** Whether the number of boxes and the width of a place should match too. */
  hasSameCells: (name: string) => boolean = () => true,
) {
  const handLayout = layoutSchema.parse(JSON.parse(readFileSync(join(getFormDir(formId), 'layout.json'), 'utf8')));
  const foundSpots = Object.values(convertToLayout((await analyze(join(getFormDir(formId), 'template.pdf'))).items));
  for (const [name, spot] of Object.entries(handLayout)) {
    const [middleX, middleY] = getMiddle(spot);
    const getDistance = (foundSpot: TextSpot | CheckSpot) => Math.hypot((getMiddle(foundSpot)[0] - middleX) / 3, getMiddle(foundSpot)[1] - middleY);
    const best = foundSpots
      .filter((foundSpot) => foundSpot.page === spot.page && 'check' in foundSpot === 'check' in spot)
      .sort((first, second) => getDistance(first) - getDistance(second))[0];
    assert.ok(best && getDistance(best) < 5, `${name} not found`);
    if ('check' in spot || 'check' in best) {
      assertNear(getMiddle(best)[0], middleX, 0.8, `${name} x`);
      assertNear(getMiddle(best)[1], middleY, 0.8, `${name} y`);
      continue;
    }
    assertNear(best.y, spot.y, 1, `${name} y`);
    if (!hasSameCells(name)) continue;
    assert.equal(best.cells, spot.cells, `${name} boxes`);
    assertNear(best.x, spot.x, spot.cells ? 0.7 : 3, `${name} x`);
    // Hand-measured dotted lines may stop earlier or later than the dots.
    assertNear(best.w, spot.w, spot.cells ? 1 : 20, `${name} width`);
  }
}

describe('finds what was measured by hand', { timeout: 60_000 }, () => {
  test('open letter boxes, diamonds and hexagons, partly on scanned pages', () => compareWithHandLayout('child-raising-allowance'));
  // Its CNP rows have 14 boxes on paper; the form uses the 13 a CNP needs.
  test('closed letter boxes', () => compareWithHandLayout('state-child-allowance', (name) => !name.endsWith('.cnp')));
});

test('flat PDF with drawn and typed places', { timeout: 30_000 }, async () => {
  const pdfDocument = await PDFDocument.create();
  const font = await pdfDocument.embedFont(StandardFonts.Helvetica);
  const page = pdfDocument.addPage([400, 400]);
  const drawText = (text: string, left: number, baseline: number) => page.drawText(text, { x: left, y: baseline, size: 10, font });
  const drawLine = (fromX: number, fromY: number, toX: number, toY: number, gray = 0, dashArray?: number[]) =>
    page.drawLine({ start: { x: fromX, y: fromY }, end: { x: toX, y: toY }, thickness: 0.8, color: rgb(gray, gray, gray), dashArray });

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
  const flatPdfPath = join(tempDir, 'flat.pdf');
  writeFileSync(flatPdfPath, await pdfDocument.save());

  const layout = convertToLayout((await analyze(flatPdfPath)).items) as Record<string, any>;
  assert.deepEqual(Object.keys(layout), ['p1_lastName', 'p1_yes', 'p1_street', 'p1_building', 'p1_cnp', 'p1_no', 'p1_phone']);
  assert.equal(layout.p1_lastName.cells, 10);
  assertNear(layout.p1_lastName.x, 80, 0.3, 'boxes x');
  assertNear(layout.p1_lastName.w, 140, 0.5, 'boxes width');
  assertNear(layout.p1_yes.check[0], 26, 0.3, 'tick x');
  assertNear(layout.p1_yes.check[1], 326, 0.3, 'tick y');
  assertNear(layout.p1_street.w, 120, 2, 'dashed line width');
  assert.equal(layout.p1_cnp.cells, 4);
});

test('explains what to do when there is nothing to write on', async () => {
  const pdfDocument = await PDFDocument.create();
  pdfDocument.addPage();
  const emptyPdfPath = join(tempDir, 'empty.pdf');
  writeFileSync(emptyPdfPath, await pdfDocument.save());
  await assert.rejects(analyze(emptyPdfPath), UnusablePdf);
  writeFileSync(emptyPdfPath, 'not a pdf');
  await assert.rejects(analyze(emptyPdfPath), UnusablePdf);
});

describe('pnpm import-form', { timeout: 60_000 }, () => {
  const formId = `test-${process.pid}`;
  const workDir = join(ROOT, '.import', formId);
  afterAll(() => rmSync(workDir, { recursive: true, force: true }));
  const templatePath = join(tempDir, 'flat.pdf'); // written by the test above
  const runImportForm = (searchPath: string, ...args: string[]) => spawnSync(process.execPath, [join(ROOT, 'packages/importer/src/import-form.ts'), templatePath, '--id', formId, ...args], {
    encoding: 'utf8', env: { ...process.env, INIT_CWD: tempDir, PATH: searchPath },
  });

  test('measures, then starts Claude Code with the skill and without bypassing permissions', () => {
    const claudeStub = join(tempDir, 'claude');
    writeFileSync(claudeStub, `#!${process.execPath}\nconsole.log('ARGS ' + JSON.stringify(process.argv.slice(2)));\n`);
    chmodSync(claudeStub, 0o755);
    const { stdout, status } = runImportForm(tempDir + delimiter + dirname(process.execPath), '--source', 'HG 1/2020; $(touch x)');
    assert.equal(status, 0);
    for (const name of ['template.pdf', 'layout.json', 'inventory.md', 'page-1.png']) assert.ok(existsSync(join(workDir, name)), name);
    const args = z.array(z.string()).parse(JSON.parse(stdout.match(/^ARGS (.*)$/m)?.at(1) ?? 'null'));
    assert.equal(args[0], '-p');
    assert.match(args[1], /add-form skill/);
    assert.ok(args[1].includes(`.import/${formId}/`) && args[1].includes('HG 1/2020; $(touch x)'));
    assert.equal(args[args.indexOf('--permission-mode') + 1], 'dontAsk');
    assert.ok(!args.some((arg) => /dangerously|bypass/.test(arg)));
  });

  test('without Claude Code it says what to do next', () => {
    const { stdout, status } = runImportForm('/nonexistent');
    assert.equal(status, 0);
    assert.match(stdout, /Claude Code is not installed/);
    assert.match(stdout, /open Claude Code in .* and paste:/);
  });
});

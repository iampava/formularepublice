// Finds the places to fill in on one page: letter boxes, tick boxes and lines.
import type { Char, Raster } from './pdf.ts';

/** Points, origin bottom-left. `y` is the printed line; `h` the height available above it. */
export interface Place {
  kind: 'boxes' | 'tick' | 'line';
  x: number;
  y: number;
  w: number;
  h: number;
  cells?: number;
  /** A closed cell: the text goes in the middle of its height. */
  closed?: boolean;
  /** Diamonds and hexagons leave less room for the X than squares. */
  pointed?: boolean;
}

interface Stroke { x0: number; x1: number; top: number; bottom: number; dark: boolean }
interface Region { x0: number; x1: number; top: number; bottom: number; fill: number }

/** 1 = ink. */
interface Mask { bits: Uint8Array; rows: number; cols: number }
type Run = { from: number; to: number; first: number; last: number };

const DARK = 110; // black lines; ignores the 50% grey drop shadows Word likes to draw
const PALE = 205; // also light grey boxes, but not tinted backgrounds
const MAX_LINE = 1.8; // thicker strokes are frames and decoration
const CELL = [7, 26] as const; // width of one letter box

// The characters of lines and boxes that are typed: ".....", "_____", "|_|_|_|", "[ ]", "□"
const TOP_LINE = '\u00af\u203e'; // boxes with only the top drawn: |¯¯|
const FILLER = `_${TOP_LINE}`;
const SMALL_BOX = '\u25a1\u2610\u25fb\u25fd\u2b1c\u2750\u274f\u2751\u2752\u25c7\u25ca\uf0a8\uf06f\uf071\uf072\uf0a3';
const TYPED = new RegExp(`[${FILLER}]*(?:\\|[${FILLER}]+)+\\|?|[${FILLER}]+\\||_{4,}|(?:[.·…‥] ?){3,}|\\[ {0,3}\\]|[${SMALL_BOX}]`, 'gu');

/**
 * Characters grouped by printed row, left to right.
 */
export function getTextRows(
  /** The printed characters of a page, in any order. */
  chars: Char[],
): Char[][] {
  const textRows: Char[][] = [];
  for (const char of [...chars].sort((first, second) => second.y - first.y || first.x - second.x)) {
    const sameRow = textRows.findLast((row) => Math.abs(row[0].y - char.y) < 2.5);
    if (sameRow) sameRow.push(char); else textRows.push([char]);
  }
  return textRows.map((row) => row.sort((first, second) => first.x - second.x));
}

/**
 * Finds the places to fill in on one page, both drawn and typed with characters.
 * Also returns the characters that are not part of a place, to read labels from.
 */
export function detectPlaces(
  /** The page drawn without its text. */
  raster: Raster,
  /** The printed characters of the page. */
  chars: Char[],
  /** The page is a scan or a drawing of a form, without real text. */
  isPicture: boolean,
): { places: Place[]; text: Char[] } {
  const typedResult = findTypedPlaces(chars);
  const drawnPlaces = findDrawnPlaces(raster, typedResult.rest, isPicture)
    // An "empty cell" that holds typed boxes or dots is just their frame.
    .filter((drawn) => !typedResult.places.some((typed) => getOverlap(drawn.x, drawn.x + drawn.w, typed.x, typed.x + typed.w) > 2 && getOverlap(drawn.y - 1, drawn.y + drawn.h, typed.y, typed.y + typed.h) > 2));
  return { places: [...drawnPlaces, ...typedResult.places], text: typedResult.rest };
}

/**
 * The numbers 0, 1, ... up to `length - 1`.
 */
function createRange(
  /** How many numbers, counting from 0. */
  length: number,
): number[] {
  return Array.from({ length }, (_, i) => i);
}

/**
 * How much two ranges overlap; negative when there is a gap between them.
 */
function getOverlap(
  /** Start of the first range. */
  firstStart: number,
  /** End of the first range. */
  firstEnd: number,
  /** Start of the second range. */
  secondStart: number,
  /** End of the second range. */
  secondEnd: number,
): number {
  return Math.min(firstEnd, secondEnd) - Math.max(firstStart, secondStart);
}

// ---- Lines and boxes that are drawn

/**
 * Swaps rows and columns, so that vertical strokes can be found like horizontal ones.
 */
function transposeMask(
  /** The mask to transpose. */
  { bits, rows, cols }: Mask,
): Mask {
  const transposedBits = new Uint8Array(bits.length);
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) transposedBits[col * rows + row] = bits[row * cols + col];
  return { bits: transposedBits, rows: cols, cols: rows };
}

/**
 * Straight strokes along the rows of an image, at most `maxThick` pixels thick.
 */
function findStrokes(
  /** Where the ink is. */
  { bits, rows, cols }: Mask,
  /** Shortest stroke to keep, in pixels. */
  minLength: number,
  /** Thickest stroke to keep, in pixels. */
  maxThick: number,
): Run[] {
  const finishedRuns: Run[] = [];
  let openRuns: Run[] = [];
  for (let row = 0; row <= rows; row++) {
    const nextRuns: Run[] = [];
    for (let col = 0; row < rows && col < cols; col++) {
      if (!bits[row * cols + col]) continue;
      const runStart = col;
      while (col < cols && bits[row * cols + col]) col++;
      if (col - runStart < minLength) continue;
      const continuedRun = openRuns.find((run) => getOverlap(run.from, run.to, runStart, col) > 0.7 * Math.max(run.to - run.from, col - runStart));
      if (continuedRun) {
        openRuns.splice(openRuns.indexOf(continuedRun), 1);
        nextRuns.push({ from: Math.min(continuedRun.from, runStart), to: Math.max(continuedRun.to, col), first: continuedRun.first, last: row });
      } else nextRuns.push({ from: runStart, to: col, first: row, last: row });
    }
    finishedRuns.push(...openRuns);
    openRuns = nextRuns;
  }
  return finishedRuns.filter((run) => run.last - run.first < maxThick);
}

/**
 * Horizontal lines made of many short dashes or dots.
 */
function findDashedLines(
  /** Where the ink is. */
  { bits, rows, cols }: Mask,
  /** Pixels per point. */
  scale: number,
): Run[] {
  const hasInk = (row: number, col: number) => bits[row * cols + col] === 1;
  const maxGap = 3.5 * scale;
  const isRowClear = (row: number, from: number, to: number) => createRange(Math.ceil((to - from) / 2)).every((i) => !hasInk(row, from + i * 2));
  const dashedLines: Run[] = [];
  for (let row = 2 * scale; row < rows - 2 * scale; row++) {
    let lineStart = -1, lineEnd = -1, pieceCount = 0;
    for (let col = 0; col <= cols; col++) {
      const isInk = col < cols && hasInk(row, col);
      if (isInk && (col === 0 || !hasInk(row, col - 1))) { if (lineStart < 0) lineStart = col; pieceCount++; }
      if (isInk) { lineEnd = col; continue; }
      if (lineStart < 0 || (col < cols && col - lineEnd < maxGap)) continue;
      const isTaken = dashedLines.some((line) => row - line.last < 2 * scale && getOverlap(line.from, line.to, lineStart, lineEnd) > 0);
      if (!isTaken && pieceCount >= 8 && lineEnd - lineStart > 20 * scale && (lineEnd - lineStart) / pieceCount < 2 * maxGap
        && isRowClear(row - 2 * scale, lineStart, lineEnd) && isRowClear(row + 2 * scale, lineStart, lineEnd)) {
        dashedLines.push({ from: lineStart, to: lineEnd + 1, first: row, last: row });
      }
      lineStart = -1;
      pieceCount = 0;
    }
  }
  return dashedLines;
}

/**
 * Connected areas without ink, small enough to be a box or a table cell.
 */
function findRegions(
  /** Where the ink is. */
  { bits, rows, cols }: Mask,
  /** Pixels per point. */
  scale: number,
): Region[] {
  const parent: number[] = [];
  const areas: { x0: number; x1: number; top: number; bottom: number; n: number }[] = [];
  const findRoot = (spanId: number) => { while (parent[spanId] !== spanId) spanId = parent[spanId] = parent[parent[spanId]]; return spanId; };
  let previousRowSpans: [number, number, number][] = [];
  for (let row = 0; row < rows; row++) {
    const rowSpans: typeof previousRowSpans = [];
    let firstTouching = 0;
    for (let col = 0; col < cols; col++) {
      if (bits[row * cols + col]) continue;
      const spanStart = col;
      while (col < cols && !bits[row * cols + col]) col++;
      const spanId = parent.length;
      parent.push(spanId);
      areas.push({ x0: spanStart, x1: col, top: row, bottom: row + 1, n: col - spanStart });
      while (firstTouching < previousRowSpans.length && previousRowSpans[firstTouching][1] <= spanStart) firstTouching++;
      for (let j = firstTouching; j < previousRowSpans.length && previousRowSpans[j][0] < col; j++) {
        const [ownRoot, aboveRoot] = [findRoot(spanId), findRoot(previousRowSpans[j][2])];
        if (ownRoot === aboveRoot) continue;
        parent[ownRoot] = aboveRoot;
        const [ownArea, aboveArea] = [areas[ownRoot], areas[aboveRoot]];
        areas[aboveRoot] = {
          x0: Math.min(ownArea.x0, aboveArea.x0),
          x1: Math.max(ownArea.x1, aboveArea.x1),
          top: Math.min(ownArea.top, aboveArea.top),
          bottom: Math.max(ownArea.bottom, aboveArea.bottom),
          n: ownArea.n + aboveArea.n,
        };
      }
      rowSpans.push([spanStart, col, spanId]);
    }
    previousRowSpans = rowSpans;
  }
  return areas
    .filter((area, i) => parent[i] === i && area.x1 - area.x0 >= 5 * scale && area.bottom - area.top >= 5 * scale && area.bottom - area.top <= 40 * scale)
    .map((area) => ({ ...area, fill: area.n / ((area.x1 - area.x0) * (area.bottom - area.top)) }));
}

/**
 * Ink that is at least 3 pixels thick: ignores hairlines and the dotted shadows of scanned pages.
 */
function findSolidAreas(
  /** Where the ink is. */
  { bits, rows, cols }: Mask,
): Mask {
  // Shrink (keep pixels whose 3x3 surroundings are all ink), then grow back.
  const spreadValue = (sourceBits: Uint8Array, value: 0 | 1) => {
    const spreadBits = sourceBits.slice();
    for (const step of [1, cols]) {
      const previousBits = spreadBits.slice();
      for (let i = step; i < spreadBits.length - step; i++) if (previousBits[i - step] === value || previousBits[i + step] === value) spreadBits[i] = value;
    }
    return spreadBits;
  };
  return { bits: spreadValue(spreadValue(bits, 0), 1), rows, cols };
}

/**
 * Is a pale stroke only the blurred edge of a dark one, or the drop shadow of a small box?
 */
function isGhost(
  /** How far apart the two strokes are, across their length. */
  distance: number,
  /** Start of the dark stroke, along its length. */
  dark0: number,
  /** End of the dark stroke, along its length. */
  dark1: number,
  /** Start of the pale stroke, along its length. */
  pale0: number,
  /** End of the pale stroke, along its length. */
  pale1: number,
): boolean {
  return (Math.abs(distance) < 1.2 && getOverlap(dark0, dark1, pale0, pale1) > 0.5 * (pale1 - pale0))
    || (Math.abs(distance) < 3.5 && dark1 - dark0 < 40 && pale0 > dark0 - 4 && pale1 < dark1 + 4);
}

/**
 * Finds the places drawn as lines and boxes: letter boxes, tick boxes, empty table cells and lines to write on.
 */
function findDrawnPlaces(
  /** The page drawn without its text. */
  raster: Raster,
  /** The printed characters that are not typed places. */
  chars: Char[],
  /** The page is a scan or a drawing of a form, without real text. */
  isPicture: boolean,
): Place[] {
  const { lum, width, height, scale, left: imageLeft, top: imageTop } = raster;
  const getInkBelow = (level: number): Mask => ({ bits: lum.map((brightness) => Number(brightness < level)), rows: height, cols: width });
  const [darkInk, faintInk] = [getInkBelow(DARK), getInkBelow(PALE)];
  const convertToPageX = (col: number) => imageLeft + col / scale;
  const convertToPageY = (row: number) => imageTop - row / scale;

  const horizontalStrokes: Stroke[] = [];
  const verticalStrokes: Stroke[] = [];
  for (const dark of isPicture ? [true] : [true, false]) { // in a scan, pale ink is mostly noise
    const inkMask = dark ? darkInk : { ...faintInk, bits: faintInk.bits.map((inkBit, i) => inkBit & ~darkInk.bits[i]) };
    const acrossStrokes = [...findStrokes(inkMask, 7 * scale, MAX_LINE * scale), ...(dark ? [] : findDashedLines(inkMask, scale))]
      .map((run): Stroke => ({ x0: convertToPageX(run.from), x1: convertToPageX(run.to), top: convertToPageY(run.first), bottom: convertToPageY(run.last + 1), dark }));
    const downStrokes = findStrokes(transposeMask(inkMask), 2.2 * scale, MAX_LINE * scale)
      .map((run): Stroke => ({ x0: convertToPageX(run.first), x1: convertToPageX(run.last + 1), top: convertToPageY(run.from), bottom: convertToPageY(run.to), dark }));
    horizontalStrokes.push(...acrossStrokes.filter((stroke) => dark || !horizontalStrokes.some((darkStroke) => darkStroke.dark && isGhost(darkStroke.top - stroke.top, darkStroke.x0, darkStroke.x1, stroke.x0, stroke.x1))));
    verticalStrokes.push(...downStrokes.filter((stroke) => dark || !verticalStrokes.some((darkStroke) => darkStroke.dark && isGhost(darkStroke.x0 - stroke.x0, darkStroke.bottom, darkStroke.top, stroke.bottom, stroke.top))));
  }

  const getTextIn = (fromX: number, toX: number, fromY: number, toY: number) =>
    chars.filter((char) => char.c.trim() && char.x + char.w / 2 > fromX && char.x + char.w / 2 < toX && char.y + char.size * 0.3 > fromY && char.y + char.size * 0.3 < toY);

  /** No writing there, neither as text nor in a picture of text. */
  const isBlank = (fromX: number, toX: number, fromY: number, toY: number) => {
    if (getTextIn(fromX, toX, fromY, toY).length) return false;
    let inkPixels = 0;
    const [firstCol, endCol, firstRow, endRow] = [(fromX + 1 - imageLeft) * scale, (toX - 1 - imageLeft) * scale, (imageTop - toY) * scale, (imageTop - fromY - 1) * scale].map(Math.round);
    for (let row = Math.max(firstRow, 0); row < endRow; row++) for (let col = Math.max(firstCol, 0); col < endCol; col++) inkPixels += darkInk.bits[row * width + col];
    return inkPixels <= 0.01 * (endCol - firstCol) * (endRow - firstRow);
  };

  // Letter boxes: evenly spaced vertical ticks standing on a line.
  const letterBoxes: Place[] = [];
  const usedBaselines = new Set<Stroke>();
  for (const baseline of horizontalStrokes) {
    const uprights = verticalStrokes
      .filter((stroke) => stroke.bottom < baseline.top + 1 && stroke.top > baseline.top + 2 && stroke.x1 > baseline.x0 - 1 && stroke.x0 < baseline.x1 + 1)
      .map((stroke) => ({ x: (stroke.x0 + stroke.x1) / 2, h: stroke.top - baseline.top, dark: stroke.dark }))
      .sort((first, second) => first.x - second.x);
    let i = 0;
    while (i < uprights.length - 1) {
      let bestChain = [uprights[i]];
      for (const secondUpright of uprights.slice(i + 1)) {
        const pitch = secondUpright.x - uprights[i].x;
        if (pitch > CELL[1]) break;
        if (pitch < CELL[0]) continue;
        const chain = [uprights[i], secondUpright];
        for (let meanPitch = pitch; ;) {
          const lastX = chain[chain.length - 1].x;
          const nextUpright = uprights.find((upright) => Math.abs(upright.x - lastX - meanPitch) < 0.12 * meanPitch) // one tick may be hidden
            ?? uprights.find((upright) => chain.length > 2 && Math.abs(upright.x - lastX - 2 * meanPitch) < 0.12 * meanPitch && isBlank(lastX, upright.x, baseline.top, baseline.top + 10));
          if (!nextUpright) break;
          chain.push(nextUpright);
          meanPitch = (nextUpright.x - chain[0].x) / Math.round((nextUpright.x - chain[0].x) / meanPitch);
        }
        if (chain.length > bestChain.length) bestChain = chain;
      }
      const isOnlyPair = bestChain.length === 2 && uprights.length === 2 && baseline.x1 - baseline.x0 - (bestChain[1].x - bestChain[0].x) < 2;
      if (bestChain.length < 3 && !isOnlyPair) { i++; continue; }
      let [rowLeft, rowRight] = [bestChain[0].x, bestChain[bestChain.length - 1].x];
      let cells = bestChain.length - 1;
      if (!isOnlyPair) {
        const pitch = (bestChain[1].x - rowLeft);
        cells = Math.round((rowRight - rowLeft) / pitch);
        const exactPitch = (rowRight - rowLeft) / cells;
        // The outermost tick can be hidden: the line still shows how far the boxes go.
        const fitsOneMore = (room: number) => bestChain[1].dark === baseline.dark && Math.abs(room / exactPitch - 1) < 0.2;
        if (fitsOneMore(rowLeft - baseline.x0) && isBlank(rowLeft - exactPitch, rowLeft, baseline.top, baseline.top + 10)) { rowLeft -= exactPitch; cells++; }
        if (fitsOneMore(baseline.x1 - rowRight) && isBlank(rowRight, rowRight + exactPitch, baseline.top, baseline.top + 10)) { rowRight += exactPitch; cells++; }
      }
      const boxHeight = Math.min(bestChain[1].h, 20);
      usedBaselines.add(baseline);
      const filledCells = createRange(cells).map((cellIndex) => rowLeft + (cellIndex * (rowRight - rowLeft)) / cells).filter((cellLeft) => {
        const cellRight = cellLeft + (rowRight - rowLeft) / cells;
        return getTextIn(cellLeft, cellRight, baseline.top, baseline.top + Math.max(boxHeight, 8)).length || !isBlank(cellLeft, cellRight, baseline.top, baseline.top + boxHeight - 2);
      }).length;
      if (filledCells <= cells / 2) letterBoxes.push({ kind: 'boxes', x: rowLeft, y: baseline.top, w: rowRight - rowLeft, h: boxHeight, cells });
      i = uprights.indexOf(bestChain[bestChain.length - 1]);
    }
  }

  // Tick boxes and empty table cells: closed shapes with nothing in them.
  const closedShapes: Place[] = [];
  for (const inkMask of [findSolidAreas(darkInk), darkInk, ...(isPicture ? [] : [faintInk])]) {
    for (const region of findRegions(inkMask, scale)) {
      const place = { x: convertToPageX(region.x0), y: convertToPageY(region.bottom), w: (region.x1 - region.x0) / scale, h: (region.bottom - region.top) / scale };
      const [centerX, centerY] = [place.x + place.w / 2, place.y + place.h / 2];
      const isInside = (other: Place) => getOverlap(other.x, other.x + other.w, place.x, place.x + place.w) > 1 && getOverlap(other.y, other.y + other.h, place.y, place.y + place.h) > 1;
      const kind = place.w <= 26 && place.h <= 20 ? 'tick' : 'line';
      if (kind === 'line' && (region.fill < 0.97 || place.h < 8 || place.w < 26)) continue;
      if (kind === 'tick' && (region.fill < 0.4 || place.w / place.h > 3 || place.h / place.w > 2)) continue;
      if (getTextIn(place.x, place.x + place.w, place.y - 2, place.y + place.h).length) continue;
      if (closedShapes.some(isInside)
        || letterBoxes.some((box) => isInside(box) && (box.cells! > 1 || kind === 'line') && (kind === 'line' || (centerX > box.x && centerX < box.x + box.w && centerY > box.y)))) continue;
      closedShapes.push({ kind, ...place, closed: true, pointed: kind === 'tick' && region.fill < 0.65 });
    }
  }
  const tickBoxes = closedShapes.filter((shape) => shape.kind === 'tick');

  // Plain lines: not a border, not underlining.
  const maxLineLength = 0.75 * (width / scale);
  const plainLines = horizontalStrokes.filter((line) => {
    const lineLength = line.x1 - line.x0;
    if (usedBaselines.has(line) || lineLength < 20 || lineLength > maxLineLength) return false;
    if (verticalStrokes.some((stroke) => stroke.x1 > line.x0 - 1.5 && stroke.x0 < line.x1 + 1.5 && stroke.top > line.bottom - 1 && stroke.bottom < line.top + 1)) return false;
    const underlinedLength = chars
      .filter((char) => char.c.trim() && char.y > line.bottom - 1 && char.y < line.top + 5)
      .reduce((sum, char) => sum + Math.max(0, getOverlap(char.x, char.x + char.w, line.x0, line.x1)), 0);
    if (underlinedLength > 0.3 * lineLength) return false;
    // Pages that are pictures: look for writing in the pixels above the line.
    const [firstCol, endCol, rowAbove] = [Math.round((line.x0 - imageLeft) * scale), Math.round((line.x1 - imageLeft) * scale), Math.floor((imageTop - line.top) * scale) - 3];
    const busyColumns = createRange(endCol - firstCol)
      .filter((colOffset) => createRange(5 * scale).some((rowOffset) => rowAbove - rowOffset > 0 && darkInk.bits[(rowAbove - rowOffset) * width + firstCol + colOffset])).length;
    // Pale lines with something right above or below are the dotted shadow of a frame.
    const rowBelow = Math.ceil((imageTop - line.bottom) * scale) + 2;
    const shadowColumns = line.dark ? 0 : createRange(endCol - firstCol)
      .filter((colOffset) => createRange(2 * scale).some((rowOffset) => faintInk.bits[(rowBelow + rowOffset) * width + firstCol + colOffset] || faintInk.bits[(rowAbove - rowOffset) * width + firstCol + colOffset])).length;
    return busyColumns < 0.25 * (endCol - firstCol) && shadowColumns < 0.5 * (endCol - firstCol);
  }).map((line): Place => ({ kind: 'line', x: line.x0, y: line.top, w: line.x1 - line.x0, h: 12 }));

  // The blurred edge of black boxes can pass for a second, pale set.
  const distinctBoxes = letterBoxes.filter((box, boxIndex) => !letterBoxes.some((other, otherIndex) =>
    (other.w > box.w || (other.w === box.w && otherIndex < boxIndex)) && Math.abs(other.y - box.y) < 2 && getOverlap(other.x, other.x + other.w, box.x, box.x + box.w) > 0.5 * box.w));
  return [
    ...distinctBoxes.filter((box) => box.cells! > 1 || !tickBoxes.some((tickBox) => getOverlap(box.x, box.x + box.w, tickBox.x, tickBox.x + tickBox.w) > 3 && getOverlap(box.y, box.y + box.h, tickBox.y, tickBox.y + tickBox.h) > 1)),
    ...closedShapes,
    ...plainLines,
  ];
}

// ---- Lines and boxes that are typed

/**
 * Finds the places typed with characters, and returns the characters left over.
 */
function findTypedPlaces(
  /** The printed characters of a page. */
  chars: Char[],
): { places: Place[]; rest: Char[] } {
  const typedPlaces: Place[] = [];
  const consumedChars = new Set<Char>();
  const textRows = getTextRows(chars);
  const getRowText = (row: Char[]) => row.filter((char) => char.c.trim()).map((char) => char.c).join('');
  // Tables drawn with characters: their borders look like lines to write on.
  const isTypedTable = textRows.filter((row) => /^\|.*\|$/.test(getRowText(row))).length > 5;
  for (const row of textRows) {
    if (isTypedTable && /^[|_]*_{15}[|_]*$/.test(getRowText(row))) { for (const char of row) consumedChars.add(char); continue; }
    // Overlapping duplicates (fake bold) would double every box; blanks between "_" carry no meaning.
    const rowChars = row.filter((char, i) => !(i && char.c === row[i - 1].c && char.x - row[i - 1].x < 0.25 * char.w));
    // One UTF-16 unit per character, so that match positions are indexes in `rowChars`.
    const rowText = rowChars.map((char) => (char.c.length === 1 ? (char.c === '\u00a0' ? ' ' : char.c) : '?')).join('');
    for (const match of rowText.matchAll(TYPED)) {
      // In "str. ....." the first dot belongs to the abbreviation.
      const skipCount = /^\. /.test(match[0]) && /\p{L}/u.test(rowText[match.index - 1] ?? '') ? 2 : 0;
      const matchedChars = rowChars.slice(match.index + skipCount, match.index + match[0].trimEnd().length);
      const { size: fontSize, y: baseline } = matchedChars[0];
      const [runLeft, runRight] = [matchedChars[0].x, matchedChars[matchedChars.length - 1].x + matchedChars[matchedChars.length - 1].w];
      const addPlace = (place: Omit<Place, 'y' | 'h'> & { y?: number }) => typedPlaces.push({ y: baseline, h: fontSize, ...place });
      const isBoxed = match[0].includes('|');
      if (!isBoxed && /[.·…‥]/.test(match[0])) {
        if (runRight - runLeft < 12 && matchedChars.length < 4 && !skipCount) continue; // an ellipsis
        addPlace({ kind: 'line', x: runLeft, w: runRight - runLeft });
      } else if (match[0].startsWith('_') && !isBoxed) {
        addPlace({ kind: 'line', x: runLeft, y: baseline - 0.1 * fontSize, w: runRight - runLeft });
      } else if (!isBoxed) {
        const tickSide = Math.min(runRight - runLeft, fontSize);
        addPlace({ kind: 'tick', x: (runLeft + runRight - tickSide) / 2, y: baseline - 0.2 * fontSize, w: tickSide });
      } else {
        const barCenters = matchedChars.filter((char) => char.c === '|').map((char) => char.x + char.w / 2);
        const cellEdges = [
          ...(match[0][0] === '|' ? [] : [barCenters.length > 1 ? 2 * barCenters[0] - barCenters[1] : runLeft]),
          ...barCenters,
          ...(match[0].endsWith('|') ? [] : [runRight]),
        ];
        const cellWidths = cellEdges.slice(1).map((edge, i) => edge - cellEdges[i]);
        const areSmall = cellWidths.every((cellWidth) => cellWidth <= 18);
        const lineBottom = baseline - 0.1 * fontSize;
        if (areSmall && cellWidths.length > 1) addPlace({ kind: 'boxes', x: cellEdges[0], y: lineBottom, w: cellEdges[cellEdges.length - 1] - cellEdges[0], cells: cellWidths.length });
        else if (areSmall && /^\|.+\|$/.test(match[0])) addPlace({ kind: 'tick', x: cellEdges[0], y: baseline - 0.2 * fontSize, w: cellWidths[0] });
        else cellWidths.forEach((cellWidth, i) => { if (cellWidth > 5) addPlace({ kind: 'line', x: cellEdges[i], y: lineBottom, w: cellWidth }); });
      }
      for (const char of matchedChars) consumedChars.add(char);
    }
  }
  return { places: typedPlaces, rest: chars.filter((char) => !consumedChars.has(char)) };
}

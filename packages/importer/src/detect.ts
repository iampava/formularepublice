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

const DARK = 110; // black lines; ignores the 50% grey drop shadows Word likes to draw
const PALE = 205; // also light grey boxes, but not tinted backgrounds
const MAX_LINE = 1.8; // thicker strokes are frames and decoration
// The width of one letter box.
const MIN_CELL_WIDTH = 7;
const MAX_CELL_WIDTH = 26;

const createRange = (n: number) => Array.from({ length: n }, (_, i) => i);
const getOverlap = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0);

// ---- Lines and boxes that are drawn

/** 1 = ink. */
interface Mask { bits: Uint8Array; rows: number; cols: number }
type Run = { from: number; to: number; first: number; last: number };

function flip({ bits, rows, cols }: Mask): Mask {
  const out = new Uint8Array(bits.length);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out[c * rows + r] = readPixel(bits, r * cols + c);
  return { bits: out, rows: cols, cols: rows };
}

/** Straight strokes along the rows of an image, at most `maxThick` pixels thick. */
function findStrokes({ bits, rows, cols }: Mask, minLength: number, maxThick: number): Run[] {
  const done: Run[] = [];
  let open: Run[] = [];
  for (let r = 0; r <= rows; r++) {
    const next: Run[] = [];
    for (let c = 0; r < rows && c < cols; c++) {
      if (!bits[r * cols + c]) continue;
      const from = c;
      while (c < cols && bits[r * cols + c]) c++;
      if (c - from < minLength) continue;
      const same = open.find((s) => getOverlap(s.from, s.to, from, c) > 0.7 * Math.max(s.to - s.from, c - from));
      if (same) {
        open.splice(open.indexOf(same), 1);
        next.push({ from: Math.min(same.from, from), to: Math.max(same.to, c), first: same.first, last: r });
      } else next.push({ from, to: c, first: r, last: r });
    }
    done.push(...open);
    open = next;
  }
  return done.filter((s) => s.last - s.first < maxThick);
}

/** Horizontal lines made of many short dashes or dots. */
function findDashedLines({ bits, rows, cols }: Mask, scale: number): Run[] {
  const hasInk = (r: number, c: number) => bits[r * cols + c] === 1;
  const gap = 3.5 * scale;
  const clear = (r: number, from: number, to: number) => createRange(Math.ceil((to - from) / 2)).every((i) => !hasInk(r, from + i * 2));
  const found: Run[] = [];
  for (let r = 2 * scale; r < rows - 2 * scale; r++) {
    let from = -1, end = -1, pieces = 0;
    for (let c = 0; c <= cols; c++) {
      const on = c < cols && hasInk(r, c);
      if (on && (c === 0 || !hasInk(r, c - 1))) { if (from < 0) from = c; pieces++; }
      if (on) { end = c; continue; }
      if (from < 0 || (c < cols && c - end < gap)) continue;
      const taken = found.some((f) => r - f.last < 2 * scale && getOverlap(f.from, f.to, from, end) > 0);
      if (!taken && pieces >= 8 && end - from > 20 * scale && (end - from) / pieces < 2 * gap && clear(r - 2 * scale, from, end) && clear(r + 2 * scale, from, end)) {
        found.push({ from, to: end + 1, first: r, last: r });
      }
      from = -1;
      pieces = 0;
    }
  }
  return found;
}

/** Connected areas without ink, small enough to be a box or a table cell. */
function findRegions({ bits, rows, cols }: Mask, scale: number): Region[] {
  const parent: number[] = [];
  const area: { x0: number; x1: number; top: number; bottom: number; n: number }[] = [];
  const getParent = (i: number) => {
    const parentId = parent[i];
    if (parentId == null) throw new Error(`Region ${i} was never created`);
    return parentId;
  };
  const getArea = (i: number) => {
    const regionArea = area[i];
    if (regionArea == null) throw new Error(`Region ${i} was never created`);
    return regionArea;
  };
  const findRoot = (i: number) => { while (getParent(i) !== i) i = parent[i] = getParent(getParent(i)); return i; };
  // The runs without ink on the row above: from and to are columns, `id` the region each started.
  let above: { from: number; to: number; id: number }[] = [];
  for (let r = 0; r < rows; r++) {
    const row: typeof above = [];
    let k = 0;
    for (let c = 0; c < cols; c++) {
      if (bits[r * cols + c]) continue;
      const from = c;
      while (c < cols && !bits[r * cols + c]) c++;
      const id = parent.length;
      parent.push(id);
      area.push({ x0: from, x1: c, top: r, bottom: r + 1, n: c - from });
      for (let spanAbove = above.at(k); spanAbove != null && spanAbove.to <= from; spanAbove = above.at(k)) k++;
      for (let j = k; ; j++) {
        const spanAbove = above.at(j);
        if (spanAbove == null || spanAbove.from >= c) break;
        const [a, b] = [findRoot(id), findRoot(spanAbove.id)];
        if (a === b) continue;
        parent[a] = b;
        const [p, q] = [getArea(a), getArea(b)];
        area[b] = { x0: Math.min(p.x0, q.x0), x1: Math.max(p.x1, q.x1), top: Math.min(p.top, q.top), bottom: Math.max(p.bottom, q.bottom), n: p.n + q.n };
      }
      row.push({ from, to: c, id });
    }
    above = row;
  }
  return area
    .filter((a, i) => parent[i] === i && a.x1 - a.x0 >= 5 * scale && a.bottom - a.top >= 5 * scale && a.bottom - a.top <= 40 * scale)
    .map((a) => ({ ...a, fill: a.n / ((a.x1 - a.x0) * (a.bottom - a.top)) }));
}

/** Ink that is at least 3 pixels thick: ignores hairlines and the dotted shadows of scanned pages. */
function findSolidAreas({ bits, rows, cols }: Mask): Mask {
  // Shrink (keep pixels whose 3x3 surroundings are all ink), then grow back.
  const spread = (src: Uint8Array, value: 0 | 1) => {
    const out = src.slice();
    for (const step of [1, cols]) {
      const from = out.slice();
      for (let i = step; i < out.length - step; i++) if (from[i - step] === value || from[i + step] === value) out[i] = value;
    }
    return out;
  };
  return { bits: spread(spread(bits, 0), 1), rows, cols };
}

/** Is a pale stroke only the blurred edge of a dark one, or the drop shadow of a small box? */
const isGhost = (distance: number, dark0: number, dark1: number, pale0: number, pale1: number) =>
  (Math.abs(distance) < 1.2 && getOverlap(dark0, dark1, pale0, pale1) > 0.5 * (pale1 - pale0))
  || (Math.abs(distance) < 3.5 && dark1 - dark0 < 40 && pale0 > dark0 - 4 && pale1 < dark1 + 4);

function findDrawnPlaces(raster: Raster, chars: Char[], picture: boolean): Place[] {
  const { lum, width, height, scale, left, top } = raster;
  const getInkBelow = (level: number): Mask => ({ bits: lum.map((v) => Number(v < level)), rows: height, cols: width });
  const [strict, faint] = [getInkBelow(DARK), getInkBelow(PALE)];
  const convertToPageX = (c: number) => left + c / scale;
  const convertToPageY = (r: number) => top - r / scale;

  const horizontal: Stroke[] = [];
  const vertical: Stroke[] = [];
  for (const dark of picture ? [true] : [true, false]) { // in a scan, pale ink is mostly noise
    const ink = dark ? strict : { ...faint, bits: faint.bits.map((v, i) => v & ~readPixel(strict.bits, i)) };
    const across = [...findStrokes(ink, 7 * scale, MAX_LINE * scale), ...(dark ? [] : findDashedLines(ink, scale))]
      .map((s): Stroke => ({ x0: convertToPageX(s.from), x1: convertToPageX(s.to), top: convertToPageY(s.first), bottom: convertToPageY(s.last + 1), dark }));
    const down = findStrokes(flip(ink), 2.2 * scale, MAX_LINE * scale)
      .map((s): Stroke => ({ x0: convertToPageX(s.first), x1: convertToPageX(s.last + 1), top: convertToPageY(s.from), bottom: convertToPageY(s.to), dark }));
    horizontal.push(...across.filter((s) => dark || !horizontal.some((d) => d.dark && isGhost(d.top - s.top, d.x0, d.x1, s.x0, s.x1))));
    vertical.push(...down.filter((s) => dark || !vertical.some((d) => d.dark && isGhost(d.x0 - s.x0, d.bottom, d.top, s.bottom, s.top))));
  }

  const getTextIn = (x0: number, x1: number, y0: number, y1: number) =>
    chars.filter((c) => c.c.trim() && c.x + c.w / 2 > x0 && c.x + c.w / 2 < x1 && c.y + c.size * 0.3 > y0 && c.y + c.size * 0.3 < y1);

  /** No writing there, neither as text nor in a picture of text. */
  const isBlank = (x0: number, x1: number, y0: number, y1: number) => {
    if (getTextIn(x0, x1, y0, y1).length) return false;
    let n = 0;
    const c0 = Math.round((x0 + 1 - left) * scale);
    const c1 = Math.round((x1 - 1 - left) * scale);
    const r0 = Math.round((top - y1) * scale);
    const r1 = Math.round((top - y0 - 1) * scale);
    for (let r = Math.max(r0, 0); r < r1; r++) {
      for (let c = Math.max(c0, 0); c < c1; c++) {
        const pixel = strict.bits[r * width + c];
        if (pixel == null) return false; // part of it is outside the image, so it is not known to be blank
        n += pixel;
      }
    }
    return n <= 0.01 * (c1 - c0) * (r1 - r0);
  };

  // Letter boxes: evenly spaced vertical ticks standing on a line.
  const boxes: Place[] = [];
  const used = new Set<Stroke>();
  for (const base of horizontal) {
    const ticks = vertical
      .filter((v) => v.bottom < base.top + 1 && v.top > base.top + 2 && v.x1 > base.x0 - 1 && v.x0 < base.x1 + 1)
      .map((v) => ({ x: (v.x0 + v.x1) / 2, h: v.top - base.top, dark: v.dark }))
      .sort((a, b) => a.x - b.x);
    let i = 0;
    for (let startTick = ticks.at(i); startTick != null && i < ticks.length - 1; startTick = ticks.at(i)) {
      let best = [startTick];
      for (const second of ticks.slice(i + 1)) {
        const pitch = second.x - startTick.x;
        if (pitch > MAX_CELL_WIDTH) break;
        if (pitch < MIN_CELL_WIDTH) continue;
        const chain = [startTick, second];
        let lastTick = second;
        for (let mean = pitch; ;) {
          const from = lastTick.x;
          const next = ticks.find((t) => Math.abs(t.x - from - mean) < 0.12 * mean) // one tick may be hidden
            ?? ticks.find((t) => chain.length > 2 && Math.abs(t.x - from - 2 * mean) < 0.12 * mean && isBlank(from, t.x, base.top, base.top + 10));
          if (!next) break;
          chain.push(next);
          lastTick = next;
          mean = (next.x - startTick.x) / Math.round((next.x - startTick.x) / mean);
        }
        if (chain.length > best.length) best = chain;
      }
      // `best` starts with `startTick`.
      const [, secondTick] = best;
      const endTick = best.at(-1);
      if (secondTick == null || endTick == null) { i++; continue; }
      const only = best.length === 2 && ticks.length === 2 && base.x1 - base.x0 - (secondTick.x - startTick.x) < 2;
      if (best.length < 3 && !only) { i++; continue; }
      let [x0, x1] = [startTick.x, endTick.x];
      let cells = best.length - 1;
      if (!only) {
        const pitch = (secondTick.x - x0);
        cells = Math.round((x1 - x0) / pitch);
        const exact = (x1 - x0) / cells;
        // The outermost tick can be hidden: the line still shows how far the boxes go.
        const fitsOneMore = (room: number) => secondTick.dark === base.dark && Math.abs(room / exact - 1) < 0.2;
        if (fitsOneMore(x0 - base.x0) && isBlank(x0 - exact, x0, base.top, base.top + 10)) { x0 -= exact; cells++; }
        if (fitsOneMore(base.x1 - x1) && isBlank(x1, x1 + exact, base.top, base.top + 10)) { x1 += exact; cells++; }
      }
      const h = Math.min(secondTick.h, 20);
      used.add(base);
      const filled = createRange(cells).map((n) => x0 + (n * (x1 - x0)) / cells).filter((x) => {
        const end = x + (x1 - x0) / cells;
        return getTextIn(x, end, base.top, base.top + Math.max(h, 8)).length || !isBlank(x, end, base.top, base.top + h - 2);
      }).length;
      if (filled <= cells / 2) boxes.push({ kind: 'boxes', x: x0, y: base.top, w: x1 - x0, h, cells });
      i = ticks.indexOf(endTick);
    }
  }

  // Tick boxes and empty table cells: closed shapes with nothing in them.
  const closed: Place[] = [];
  for (const ink of [findSolidAreas(strict), strict, ...(picture ? [] : [faint])]) {
    for (const r of findRegions(ink, scale)) {
      const place = { x: convertToPageX(r.x0), y: convertToPageY(r.bottom), w: (r.x1 - r.x0) / scale, h: (r.bottom - r.top) / scale };
      const [cx, cy] = [place.x + place.w / 2, place.y + place.h / 2];
      const isInside = (p: Place) => getOverlap(p.x, p.x + p.w, place.x, place.x + place.w) > 1 && getOverlap(p.y, p.y + p.h, place.y, place.y + place.h) > 1;
      const kind = place.w <= 26 && place.h <= 20 ? 'tick' : 'line';
      if (kind === 'line' && (r.fill < 0.97 || place.h < 8 || place.w < 26)) continue;
      if (kind === 'tick' && (r.fill < 0.4 || place.w / place.h > 3 || place.h / place.w > 2)) continue;
      if (getTextIn(place.x, place.x + place.w, place.y - 2, place.y + place.h).length) continue;
      if (closed.some(isInside) || boxes.some((b) => isInside(b) && ((b.cells ?? 0) > 1 || kind === 'line') && (kind === 'line' || (cx > b.x && cx < b.x + b.w && cy > b.y)))) continue;
      closed.push({ kind, ...place, closed: true, pointed: kind === 'tick' && r.fill < 0.65 });
    }
  }
  const ticks = closed.filter((p) => p.kind === 'tick');

  // Plain lines: not a border, not underlining.
  const wide = 0.75 * (width / scale);
  const lines = horizontal.filter((l) => {
    const length = l.x1 - l.x0;
    if (used.has(l) || length < 20 || length > wide) return false;
    if (vertical.some((v) => v.x1 > l.x0 - 1.5 && v.x0 < l.x1 + 1.5 && v.top > l.bottom - 1 && v.bottom < l.top + 1)) return false;
    const underlined = chars.filter((c) => c.c.trim() && c.y > l.bottom - 1 && c.y < l.top + 5).reduce((sum, c) => sum + Math.max(0, getOverlap(c.x, c.x + c.w, l.x0, l.x1)), 0);
    if (underlined > 0.3 * length) return false;
    // Pages that are pictures: look for writing in the pixels above the line.
    const [c0, c1, r1] = [Math.round((l.x0 - left) * scale), Math.round((l.x1 - left) * scale), Math.floor((top - l.top) * scale) - 3];
    const busy = createRange(c1 - c0).filter((i) => createRange(5 * scale).some((j) => r1 - j > 0 && strict.bits[(r1 - j) * width + c0 + i])).length;
    // Pale lines with something right above or below are the dotted shadow of a frame.
    const r2 = Math.ceil((top - l.bottom) * scale) + 2;
    const shadow = l.dark ? 0 : createRange(c1 - c0).filter((i) => createRange(2 * scale).some((j) => faint.bits[(r2 + j) * width + c0 + i] || faint.bits[(r1 - j) * width + c0 + i])).length;
    return busy < 0.25 * (c1 - c0) && shadow < 0.5 * (c1 - c0);
  }).map((l): Place => ({ kind: 'line', x: l.x0, y: l.top, w: l.x1 - l.x0, h: 12 }));

  // The blurred edge of black boxes can pass for a second, pale set.
  const single = boxes.filter((b, i) => !boxes.some((o, j) => (o.w > b.w || (o.w === b.w && j < i)) && Math.abs(o.y - b.y) < 2 && getOverlap(o.x, o.x + o.w, b.x, b.x + b.w) > 0.5 * b.w));
  return [...single.filter((b) => (b.cells ?? 0) > 1 || !ticks.some((t) => getOverlap(b.x, b.x + b.w, t.x, t.x + t.w) > 3 && getOverlap(b.y, b.y + b.h, t.y, t.y + t.h) > 1)), ...closed, ...lines];
}

// ---- Lines and boxes that are typed: ".....", "_____", "|_|_|_|", "[ ]", "□"

/** Characters grouped by printed row, left to right. */
export function getTextRows(chars: Char[]): Char[][] {
  const rows: Char[][] = [];
  for (const c of [...chars].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.findLast((r) => {
      const firstChar = r.at(0);
      return firstChar != null && Math.abs(firstChar.y - c.y) < 2.5;
    });
    if (row) row.push(c); else rows.push([c]);
  }
  return rows.map((r) => r.sort((a, b) => a.x - b.x));
}

const TOP_LINE = '\u00af\u203e'; // boxes with only the top drawn: |¯¯|
const FILLER = `_${TOP_LINE}`;
const SMALL_BOX = '\u25a1\u2610\u25fb\u25fd\u2b1c\u2750\u274f\u2751\u2752\u25c7\u25ca\uf0a8\uf06f\uf071\uf072\uf0a3';
const TYPED = new RegExp(`[${FILLER}]*(?:\\|[${FILLER}]+)+\\|?|[${FILLER}]+\\||_{4,}|(?:[.·…‥] ?){3,}|\\[ {0,3}\\]|[${SMALL_BOX}]`, 'gu');

function findTypedPlaces(chars: Char[]): { places: Place[]; rest: Char[] } {
  const places: Place[] = [];
  const consumed = new Set<Char>();
  const rows = getTextRows(chars);
  const getRowText = (row: Char[]) => row.filter((c) => c.c.trim()).map((c) => c.c).join('');
  // Tables drawn with characters: their borders look like lines to write on.
  const typedTable = rows.filter((row) => /^\|.*\|$/.test(getRowText(row))).length > 5;
  for (const row of rows) {
    if (typedTable && /^[|_]*_{15}[|_]*$/.test(getRowText(row))) { for (const c of row) consumed.add(c); continue; }
    // Overlapping duplicates (fake bold) would double every box; blanks between "_" carry no meaning.
    const line = row.filter((c, i) => {
      const previousChar = i > 0 ? row.at(i - 1) : null;
      return !(previousChar != null && c.c === previousChar.c && c.x - previousChar.x < 0.25 * c.w);
    });
    // One UTF-16 unit per character, so that match positions are indexes in `line`.
    const text = line.map((c) => (c.c.length === 1 ? (c.c === '\u00a0' ? ' ' : c.c) : '?')).join('');
    for (const m of text.matchAll(TYPED)) {
      const [typed] = m;
      // In "str. ....." the first dot belongs to the abbreviation.
      const skip = /^\. /.test(typed) && /\p{L}/u.test(text.charAt(m.index - 1)) ? 2 : 0;
      const run = line.slice(m.index + skip, m.index + typed.trimEnd().length);
      const firstChar = run.at(0);
      const lastChar = run.at(-1);
      if (firstChar == null || lastChar == null) continue;
      const { size, y } = firstChar;
      const [x0, x1] = [firstChar.x, lastChar.x + lastChar.w];
      const add = (p: Omit<Place, 'y' | 'h'> & { y?: number }) => places.push({ y, h: size, ...p });
      const boxed = typed.includes('|');
      if (!boxed && /[.·…‥]/.test(typed)) {
        if (x1 - x0 < 12 && run.length < 4 && !skip) continue; // an ellipsis
        add({ kind: 'line', x: x0, w: x1 - x0 });
      } else if (typed.startsWith('_') && !boxed) {
        add({ kind: 'line', x: x0, y: y - 0.1 * size, w: x1 - x0 });
      } else if (!boxed) {
        const side = Math.min(x1 - x0, size);
        add({ kind: 'tick', x: (x0 + x1 - side) / 2, y: y - 0.2 * size, w: side });
      } else {
        const bars = run.filter((c) => c.c === '|').map((c) => c.x + c.w / 2);
        const [firstBar, secondBar] = bars;
        // A box left open on the left is as wide as the next one.
        const leftEdge = firstBar != null && secondBar != null ? 2 * firstBar - secondBar : x0;
        const edges = [...(typed.startsWith('|') ? [] : [leftEdge]), ...bars, ...(typed.endsWith('|') ? [] : [x1])];
        const cellSpans = getSpansBetween(edges);
        const firstSpan = cellSpans.at(0);
        const lastSpan = cellSpans.at(-1);
        const small = cellSpans.every(({ start, end }) => end - start <= 18);
        const bottom = y - 0.1 * size;
        if (small && cellSpans.length > 1 && firstSpan != null && lastSpan != null) add({ kind: 'boxes', x: firstSpan.start, y: bottom, w: lastSpan.end - firstSpan.start, cells: cellSpans.length });
        else if (small && firstSpan != null && /^\|.+\|$/.test(typed)) add({ kind: 'tick', x: firstSpan.start, y: y - 0.2 * size, w: firstSpan.end - firstSpan.start });
        else for (const { start, end } of cellSpans) if (end - start > 5) add({ kind: 'line', x: start, y: bottom, w: end - start });
      }
      for (const c of run) consumed.add(c);
    }
  }
  return { places, rest: chars.filter((c) => !consumed.has(c)) };
}

/** `picture`: the page is a scan or a drawing of a form, without real text. */
export function detectPlaces(raster: Raster, chars: Char[], picture: boolean): { places: Place[]; text: Char[] } {
  const typed = findTypedPlaces(chars);
  const drawn = findDrawnPlaces(raster, typed.rest, picture)
    // An "empty cell" that holds typed boxes or dots is just their frame.
    .filter((d) => !typed.places.some((t) => getOverlap(d.x, d.x + d.w, t.x, t.x + t.w) > 2 && getOverlap(d.y - 1, d.y + d.h, t.y, t.y + t.h) > 2));
  return { places: [...drawn, ...typed.places], text: typed.rest };
}

/** Whether a pixel of a mask is ink (1) or not (0). Outside the image there is no ink. */
function readPixel(
  /** The pixels of the mask, row after row. */
  maskBits: Uint8Array,
  /** Where the pixel is in `maskBits`. */
  pixelIndex: number,
): number {
  return maskBits[pixelIndex] ?? 0;
}

/** The stretches between each two neighbouring positions, left to right. */
function getSpansBetween(
  /** Positions sorted from left to right. */
  edges: number[],
): { start: number; end: number }[] {
  const spans: { start: number; end: number }[] = [];
  let previousEdge: number | null = null;
  for (const edge of edges) {
    if (previousEdge != null) spans.push({ start: previousEdge, end: edge });
    previousEdge = edge;
  }
  return spans;
}

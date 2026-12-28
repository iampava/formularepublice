// Reading a PDF: printed characters with exact positions, input fields, and page images.
import { readFileSync } from 'node:fs';
import { Canvas, createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { z } from 'zod';

const { OPS, Util } = pdfjs;
const assets = new URL('../node_modules/pdfjs-dist/', import.meta.url).pathname;
const TEXT_OPS = new Set<number>([OPS.showText, OPS.showSpacedText, OPS.nextLineShowText, OPS.nextLineSetSpacingShowText]);

// pdf.js types what it reads from the PDF loosely (`any`, `object`), so it is checked here.

/**
 * In Node, pdf.js draws on an @napi-rs/canvas canvas (its own canvas factory uses that package), but its types only
 * know the browser's canvas, and TypeScript cannot express the difference. This checks at runtime that the canvas is
 * an @napi-rs one; that it then passes for an `HTMLCanvasElement` is declared here, not checked.
 */
const drawableCanvasSchema = z.custom<HTMLCanvasElement>((value) => value instanceof Canvas, 'Not an @napi-rs/canvas canvas');
/** The argument of a showText operation: glyphs, and numbers that move the pen back. */
const shownGlyphsSchema = z.array(z.union([z.number(), z.object({ unicode: z.string(), width: z.number(), isSpace: z.boolean().optional() })]));
/** What tells apart the annotations that are places to write: widgets that are not buttons or signatures. */
const annotationSchema = z.object({ subtype: z.string(), fieldType: z.string().nullish(), pushButton: z.boolean().optional() });
const writableWidgetSchema = z.object({ fieldName: z.string(), rect: z.tuple([z.number(), z.number(), z.number(), z.number()]) });

/** Points, origin bottom-left (as in layout.json). `y` is the baseline. */
export interface Char { c: string; x: number; y: number; w: number; size: number }
export interface Widget { name: string; tick: boolean; x0: number; y0: number; x1: number; y1: number }
/** Brightness (0-255) of each pixel, `scale` pixels per point. `left` and `top`: where the image's corner is on the page. */
export interface Raster { lum: Uint8Array; width: number; height: number; scale: number; left: number; top: number }
/** Points, origin bottom-left. */
export interface PageBox { left: number; bottom: number; right: number; top: number }

export const openPdf = (path: string): Promise<PDFDocumentProxy> => pdfjs.getDocument({
  data: new Uint8Array(readFileSync(path)),
  standardFontDataUrl: `${assets}standard_fonts/`,
  cMapUrl: `${assets}cmaps/`,
  cMapPacked: true,
  wasmUrl: `${assets}wasm/`,
  verbosity: 0,
}).promise;

// Page rotation is ignored everywhere, because the engine writes in unrotated coordinates.
const getView = (page: PDFPageProxy, scale: number) => page.getViewport({ scale, rotation: 0 });

export async function renderPage(page: PDFPageProxy, scale: number, withText = true): Promise<Canvas> {
  const viewport = getView(page, scale);
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  await page.render({
    canvas: drawableCanvasSchema.parse(canvas),
    viewport,
    annotationMode: pdfjs.AnnotationMode.DISABLE,
    operationsFilter: withText ? undefined : (i, list) => {
      const operation = list.fnArray.at(i);
      return operation == null || !TEXT_OPS.has(operation);
    },
  }).promise;
  return canvas;
}

/** The page without its text: only lines, boxes and pictures. */
export async function renderShapes(page: PDFPageProxy, scale: number): Promise<Raster> {
  const { width, height, data } = await renderPage(page, scale, false).then((c) => c.getContext('2d').getImageData(0, 0, c.width, c.height));
  const lum = new Uint8Array(width * height);
  for (let i = 0; i < lum.length; i++) {
    const red = data[i * 4];
    const green = data[i * 4 + 1];
    const blue = data[i * 4 + 2];
    if (red == null || green == null || blue == null) throw new Error(`The image of page ${page.pageNumber} has fewer pixels than ${width}x${height}`);
    lum[i] = 0.299 * red + 0.587 * green + 0.114 * blue;
  }
  const { left, top } = getPageBox(page);
  return { lum, width, height, scale, left, top };
}

/** The edges of a page, in points. */
export function getPageBox(page: PDFPageProxy): PageBox {
  const [left, bottom, right, top] = page.view;
  if (left == null || bottom == null || right == null || top == null) throw new Error(`Page ${page.pageNumber} has no complete view box: ${JSON.stringify(page.view)}`);
  return { left, bottom, right, top };
}

interface TextState { ctm: number[]; font: string; size: number; charSpacing: number; wordSpacing: number; hScale: number; rise: number; leading: number }

/** pdf.js only reports positions per run of text; boxes typed as "|_|_|" need them per character. */
export async function readChars(page: PDFPageProxy): Promise<Char[]> {
  const { fnArray, argsArray } = await page.getOperatorList({ annotationMode: pdfjs.AnnotationMode.DISABLE });
  const chars: Char[] = [];
  let s: TextState = { ctm: [1, 0, 0, 1, 0, 0], font: '', size: 0, charSpacing: 0, wordSpacing: 0, hScale: 1, rise: 0, leading: 0 };
  const stack: TextState[] = [];
  let matrix = [1, 0, 0, 1, 0, 0];
  // Where the current line of text starts, and where the next glyph goes, in text space.
  let lineStart = { x: 0, y: 0 };
  let glyphStart = { x: 0, y: 0 };
  const move = (x: number, y: number) => { lineStart = { x: lineStart.x + x, y: lineStart.y + y }; glyphStart = { ...lineStart }; };

  fnArray.forEach((fn, i) => {
    const a = argsArray[i] ?? [];
    if (fn === OPS.save) stack.push({ ...s });
    else if (fn === OPS.restore) s = stack.pop() ?? s;
    else if (fn === OPS.transform) s.ctm = Util.transform(s.ctm, a);
    else if (fn === OPS.paintFormXObjectBegin) { stack.push({ ...s }); const [formMatrix] = a; if (formMatrix) s.ctm = Util.transform(s.ctm, formMatrix); }
    else if (fn === OPS.paintFormXObjectEnd) s = stack.pop() ?? s;
    else if (fn === OPS.beginText) { matrix = [1, 0, 0, 1, 0, 0]; lineStart = { x: 0, y: 0 }; glyphStart = { x: 0, y: 0 }; }
    else if (fn === OPS.setTextMatrix) { const [firstArgument] = a; matrix = [...(a.length === 1 ? firstArgument : a)]; lineStart = { x: 0, y: 0 }; glyphStart = { x: 0, y: 0 }; }
    else if (fn === OPS.setFont) [s.font, s.size] = a;
    else if (fn === OPS.setCharSpacing) [s.charSpacing] = a;
    else if (fn === OPS.setWordSpacing) [s.wordSpacing] = a;
    else if (fn === OPS.setHScale) { const [hScalePercent] = a; s.hScale = hScalePercent / 100; }
    else if (fn === OPS.setTextRise) [s.rise] = a;
    else if (fn === OPS.setLeading) { const [leading] = a; s.leading = -leading; }
    else if (fn === OPS.moveText) { const [moveX, moveY] = a; move(moveX, moveY); }
    else if (fn === OPS.setLeadingMoveText) { const [moveX, moveY] = a; s.leading = moveY; move(moveX, moveY); }
    else if (fn === OPS.nextLine) move(0, s.leading);
    else if (fn === OPS.showText) {
      const font = page.commonObjs.has(s.font) ? page.commonObjs.get(s.font) : undefined;
      const unit = font?.fontMatrix?.at(0) ?? 0.001;
      const [m0, m1, m2, m3, m4, m5] = Util.transform(s.ctm, matrix);
      const across = Math.hypot(m0, m1);
      const [shownGlyphs] = a;
      for (const glyph of shownGlyphsSchema.parse(shownGlyphs)) {
        if (typeof glyph === 'number') { glyphStart.x -= (glyph / 1000) * s.size * s.hScale; continue; }
        const width = glyph.width * unit * s.size * s.hScale;
        const x = m0 * glyphStart.x + m2 * (glyphStart.y + s.rise) + m4;
        const y = m1 * glyphStart.x + m3 * (glyphStart.y + s.rise) + m5;
        // Ligatures and invisible glyphs give 2+ or 0 characters.
        const parts = [...glyph.unicode];
        for (const [n, c] of parts.entries()) {
          chars.push({ c, x: x + (n * width * across) / parts.length, y, w: (width * across) / parts.length, size: Math.abs(s.size) * Math.hypot(m2, m3) });
        }
        glyphStart.x += width + (s.charSpacing + (glyph.isSpace ? s.wordSpacing : 0)) * s.hScale;
      }
    }
  });
  return chars;
}

export async function readWidgets(page: PDFPageProxy): Promise<Widget[]> {
  const annotations: unknown[] = await page.getAnnotations();
  return annotations.flatMap((annotation) => {
    const { subtype, fieldType, pushButton } = annotationSchema.parse(annotation);
    if (subtype !== 'Widget' || pushButton || fieldType === 'Sig') return [];
    const { fieldName, rect } = writableWidgetSchema.parse(annotation);
    const [x0, y0, x1, y1] = rect;
    return [{ name: fieldName, tick: fieldType === 'Btn', x0, y0, x1, y1 }];
  });
}

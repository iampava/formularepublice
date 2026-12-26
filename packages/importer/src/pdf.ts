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
    operationsFilter: withText ? undefined : (i, list) => !TEXT_OPS.has(list.fnArray[i]),
  }).promise;
  return canvas;
}

/** The page without its text: only lines, boxes and pictures. */
export async function renderShapes(page: PDFPageProxy, scale: number): Promise<Raster> {
  const { width, height, data } = await renderPage(page, scale, false).then((c) => c.getContext('2d').getImageData(0, 0, c.width, c.height));
  const lum = new Uint8Array(width * height);
  for (let i = 0; i < lum.length; i++) lum[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  return { lum, width, height, scale, left: page.view[0], top: page.view[3] };
}

interface TextState { ctm: number[]; font: string; size: number; charSpacing: number; wordSpacing: number; hScale: number; rise: number; leading: number }

/** pdf.js only reports positions per run of text; boxes typed as "|_|_|" need them per character. */
export async function readChars(page: PDFPageProxy): Promise<Char[]> {
  const { fnArray, argsArray } = await page.getOperatorList({ annotationMode: pdfjs.AnnotationMode.DISABLE });
  const chars: Char[] = [];
  let s: TextState = { ctm: [1, 0, 0, 1, 0, 0], font: '', size: 0, charSpacing: 0, wordSpacing: 0, hScale: 1, rise: 0, leading: 0 };
  const stack: TextState[] = [];
  let matrix = [1, 0, 0, 1, 0, 0];
  let line = [0, 0];
  let at = [0, 0];
  const move = (x: number, y: number) => { line = [line[0] + x, line[1] + y]; at = [...line]; };

  fnArray.forEach((fn, i) => {
    const a = argsArray[i] ?? [];
    if (fn === OPS.save) stack.push({ ...s });
    else if (fn === OPS.restore) s = stack.pop() ?? s;
    else if (fn === OPS.transform) s.ctm = Util.transform(s.ctm, a);
    else if (fn === OPS.paintFormXObjectBegin) { stack.push({ ...s }); if (a[0]) s.ctm = Util.transform(s.ctm, a[0]); }
    else if (fn === OPS.paintFormXObjectEnd) s = stack.pop() ?? s;
    else if (fn === OPS.beginText) { matrix = [1, 0, 0, 1, 0, 0]; line = [0, 0]; at = [0, 0]; }
    else if (fn === OPS.setTextMatrix) { matrix = [...(a.length === 1 ? a[0] : a)]; line = [0, 0]; at = [0, 0]; }
    else if (fn === OPS.setFont) [s.font, s.size] = a;
    else if (fn === OPS.setCharSpacing) s.charSpacing = a[0];
    else if (fn === OPS.setWordSpacing) s.wordSpacing = a[0];
    else if (fn === OPS.setHScale) s.hScale = a[0] / 100;
    else if (fn === OPS.setTextRise) s.rise = a[0];
    else if (fn === OPS.setLeading) s.leading = -a[0];
    else if (fn === OPS.moveText) move(a[0], a[1]);
    else if (fn === OPS.setLeadingMoveText) { s.leading = a[1]; move(a[0], a[1]); }
    else if (fn === OPS.nextLine) move(0, s.leading);
    else if (fn === OPS.showText) {
      const font = page.commonObjs.has(s.font) ? page.commonObjs.get(s.font) : undefined;
      const unit = font?.fontMatrix?.[0] ?? 0.001;
      const m = Util.transform(s.ctm, matrix);
      const across = Math.hypot(m[0], m[1]);
      for (const glyph of shownGlyphsSchema.parse(a[0])) {
        if (typeof glyph === 'number') { at[0] -= (glyph / 1000) * s.size * s.hScale; continue; }
        const width = glyph.width * unit * s.size * s.hScale;
        const x = m[0] * at[0] + m[2] * (at[1] + s.rise) + m[4];
        const y = m[1] * at[0] + m[3] * (at[1] + s.rise) + m[5];
        // Ligatures and invisible glyphs give 2+ or 0 characters.
        const parts = [...glyph.unicode];
        for (const [n, c] of parts.entries()) {
          chars.push({ c, x: x + (n * width * across) / parts.length, y, w: (width * across) / parts.length, size: Math.abs(s.size) * Math.hypot(m[2], m[3]) });
        }
        at[0] += width + (s.charSpacing + (glyph.isSpace ? s.wordSpacing : 0)) * s.hScale;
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
    return [{ name: fieldName, tick: fieldType === 'Btn', x0: rect[0], y0: rect[1], x1: rect[2], y1: rect[3] }];
  });
}

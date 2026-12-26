// Reading a PDF: printed characters with exact positions, input fields, and page images.
import { readFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import type { Canvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';

const { OPS, Util } = pdfjs;
const pdfjsAssetsDir = new URL('../node_modules/pdfjs-dist/', import.meta.url).pathname;
const TEXT_OPS = new Set<number>([OPS.showText, OPS.showSpacedText, OPS.nextLineShowText, OPS.nextLineSetSpacingShowText]);

/** Points, origin bottom-left (as in layout.json). `y` is the baseline. */
export interface Char { c: string; x: number; y: number; w: number; size: number }
export interface Widget { name: string; tick: boolean; x0: number; y0: number; x1: number; y1: number }
/** Brightness (0-255) of each pixel, `scale` pixels per point. `left` and `top`: where the image's corner is on the page. */
export interface Raster { lum: Uint8Array; width: number; height: number; scale: number; left: number; top: number }

/**
 * Opens a PDF file with pdf.js, with the fonts and character maps it needs to read text.
 */
export const openPdf = (
  /** Path of the PDF file on disk. */
  pdfPath: string,
): Promise<PDFDocumentProxy> => pdfjs.getDocument({
  data: new Uint8Array(readFileSync(pdfPath)),
  standardFontDataUrl: `${pdfjsAssetsDir}standard_fonts/`,
  cMapUrl: `${pdfjsAssetsDir}cmaps/`,
  cMapPacked: true,
  wasmUrl: `${pdfjsAssetsDir}wasm/`,
  verbosity: 0,
}).promise;

/**
 * Draws a page onto a new canvas, without its input fields.
 */
export async function renderPage(
  /** The page to draw. */
  page: PDFPageProxy,
  /** Pixels per point. */
  scale: number,
  /** Whether to draw the printed text too, or only lines, boxes and pictures. */
  withText = true,
): Promise<Canvas> {
  const viewport = getUnrotatedViewport(page, scale);
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  await page.render({
    canvas: canvas as unknown as HTMLCanvasElement,
    viewport,
    annotationMode: pdfjs.AnnotationMode.DISABLE,
    operationsFilter: withText ? undefined : ((operationIndex: number, operatorList: { fnArray: number[] }) => !TEXT_OPS.has(operatorList.fnArray[operationIndex])) as (operationIndex: number) => boolean,
  }).promise;
  return canvas;
}

/**
 * The page without its text: only lines, boxes and pictures.
 */
export async function renderShapes(
  /** The page to draw. */
  page: PDFPageProxy,
  /** Pixels per point. */
  scale: number,
): Promise<Raster> {
  const { width, height, data } = await renderPage(page, scale, false).then((canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height));
  const lum = new Uint8Array(width * height);
  for (let pixelIndex = 0; pixelIndex < lum.length; pixelIndex++) lum[pixelIndex] = 0.299 * data[pixelIndex * 4] + 0.587 * data[pixelIndex * 4 + 1] + 0.114 * data[pixelIndex * 4 + 2];
  return { lum, width, height, scale, left: page.view[0], top: page.view[3] };
}

interface TextState { ctm: number[]; font: string; size: number; charSpacing: number; wordSpacing: number; hScale: number; rise: number; leading: number }

/**
 * pdf.js only reports positions per run of text; boxes typed as "|_|_|" need them per character.
 */
export async function readChars(
  /** The page whose printed characters to read. */
  page: PDFPageProxy,
): Promise<Char[]> {
  const { fnArray, argsArray } = await page.getOperatorList({ annotationMode: pdfjs.AnnotationMode.DISABLE });
  const chars: Char[] = [];
  let textState: TextState = { ctm: [1, 0, 0, 1, 0, 0], font: '', size: 0, charSpacing: 0, wordSpacing: 0, hScale: 1, rise: 0, leading: 0 };
  const stateStack: TextState[] = [];
  let textMatrix = [1, 0, 0, 1, 0, 0];
  let lineStart = [0, 0];
  let textCursor = [0, 0];
  const moveToNextLine = (offsetX: number, offsetY: number) => { lineStart = [lineStart[0] + offsetX, lineStart[1] + offsetY]; textCursor = [...lineStart]; };

  fnArray.forEach((fn, operatorIndex) => {
    const operatorArgs = argsArray[operatorIndex] ?? [];
    if (fn === OPS.save) stateStack.push({ ...textState });
    else if (fn === OPS.restore) textState = stateStack.pop() ?? textState;
    else if (fn === OPS.transform) textState.ctm = Util.transform(textState.ctm, operatorArgs);
    else if (fn === OPS.paintFormXObjectBegin) { stateStack.push({ ...textState }); if (operatorArgs[0]) textState.ctm = Util.transform(textState.ctm, operatorArgs[0]); }
    else if (fn === OPS.paintFormXObjectEnd) textState = stateStack.pop() ?? textState;
    else if (fn === OPS.beginText) { textMatrix = [1, 0, 0, 1, 0, 0]; lineStart = [0, 0]; textCursor = [0, 0]; }
    else if (fn === OPS.setTextMatrix) { textMatrix = [...(operatorArgs.length === 1 ? operatorArgs[0] : operatorArgs)]; lineStart = [0, 0]; textCursor = [0, 0]; }
    else if (fn === OPS.setFont) [textState.font, textState.size] = operatorArgs;
    else if (fn === OPS.setCharSpacing) textState.charSpacing = operatorArgs[0];
    else if (fn === OPS.setWordSpacing) textState.wordSpacing = operatorArgs[0];
    else if (fn === OPS.setHScale) textState.hScale = operatorArgs[0] / 100;
    else if (fn === OPS.setTextRise) textState.rise = operatorArgs[0];
    else if (fn === OPS.setLeading) textState.leading = -operatorArgs[0];
    else if (fn === OPS.moveText) moveToNextLine(operatorArgs[0], operatorArgs[1]);
    else if (fn === OPS.setLeadingMoveText) { textState.leading = operatorArgs[1]; moveToNextLine(operatorArgs[0], operatorArgs[1]); }
    else if (fn === OPS.nextLine) moveToNextLine(0, textState.leading);
    else if (fn === OPS.showText) {
      const font = page.commonObjs.has(textState.font) ? page.commonObjs.get(textState.font) : undefined;
      const fontUnit = font?.fontMatrix?.[0] ?? 0.001;
      const pageMatrix = Util.transform(textState.ctm, textMatrix);
      const across = Math.hypot(pageMatrix[0], pageMatrix[1]);
      for (const glyph of operatorArgs[0]) {
        if (typeof glyph === 'number') { textCursor[0] -= (glyph / 1000) * textState.size * textState.hScale; continue; }
        const glyphWidth = glyph.width * fontUnit * textState.size * textState.hScale;
        const glyphX = pageMatrix[0] * textCursor[0] + pageMatrix[2] * (textCursor[1] + textState.rise) + pageMatrix[4];
        const glyphY = pageMatrix[1] * textCursor[0] + pageMatrix[3] * (textCursor[1] + textState.rise) + pageMatrix[5];
        // Ligatures and invisible glyphs give 2+ or 0 characters.
        const glyphCharacters = [...(glyph.unicode as string)];
        for (const [characterIndex, character] of glyphCharacters.entries()) {
          chars.push({
            c: character,
            x: glyphX + (characterIndex * glyphWidth * across) / glyphCharacters.length,
            y: glyphY,
            w: (glyphWidth * across) / glyphCharacters.length,
            size: Math.abs(textState.size) * Math.hypot(pageMatrix[2], pageMatrix[3]),
          });
        }
        textCursor[0] += glyphWidth + (textState.charSpacing + (glyph.isSpace ? textState.wordSpacing : 0)) * textState.hScale;
      }
    }
  });
  return chars;
}

/**
 * Reads the AcroForm input fields of a page: text fields and tick boxes, without buttons and signatures.
 */
export async function readWidgets(
  /** The page whose input fields to read. */
  page: PDFPageProxy,
): Promise<Widget[]> {
  return (await page.getAnnotations())
    .filter((annotation) => annotation.subtype === 'Widget' && !annotation.pushButton && annotation.fieldType !== 'Sig')
    .map((annotation) => ({ name: annotation.fieldName as string, tick: annotation.fieldType === 'Btn', x0: annotation.rect[0], y0: annotation.rect[1], x1: annotation.rect[2], y1: annotation.rect[3] }));
}

/**
 * The page viewport without its rotation, because the engine writes in unrotated coordinates.
 */
function getUnrotatedViewport(
  /** The page to measure. */
  page: PDFPageProxy,
  /** Pixels per point. */
  scale: number,
) {
  return page.getViewport({ scale, rotation: 0 });
}

import { PDFDocument, PDFDict, PDFName, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { getAllFields, resolve } from './model';
import { validateDate } from './validators';
import type { Data, Form, Layout, Target } from './types';

export type Mark = { target: Target; text?: string; tick?: boolean };

const INK = rgb(0.04, 0.1, 0.45);
const SIZE = 10.5;

/**
 * What to write where: [{ target, text } | { target, tick: true }].
 */
export function planMarks(
  /** The form the answers belong to. */
  form: Form,
  /** The user's answers. */
  data: Data,
): Mark[] {
  const marks: Mark[] = [];
  for (const field of getAllFields(form)) {
    const value = resolve(form, field, data);
    if (value === undefined || value === '') continue;
    if (field.options) {
      const chosen = Array.isArray(value) ? value : [String(value)];
      for (const option of field.options) if (option.pdf && chosen.includes(option.value)) marks.push({ target: option.pdf, tick: true });
    }
    if (!field.pdf) continue;
    let text = String(value).normalize('NFC').trim();
    if (field.type === 'date') {
      if (validateDate(text)) continue; // half-typed
      const [year, month, day] = text.split('-');
      text = field.long ? `${day}.${month}.${year}` : day + month + year.slice(2);
    } else if (field.check === 'iban' || field.check === 'phone') {
      text = text.replace(/[\s.\-()]/g, '').toUpperCase();
    } else if (field.check !== 'email' && !field.options) {
      text = text.toLocaleUpperCase('ro');
    }
    if (text) marks.push({ target: field.pdf, text });
  }
  return marks;
}

export interface FillInput {
  form: Form;
  title: string;
  data: Data;
  layout: Layout;
  template: ArrayBuffer | Uint8Array;
  fontBytes: ArrayBuffer | Uint8Array;
}

/**
 * Writes the answers onto the blank PDF and returns the filled one.
 */
export async function fillPdf(
  /** The form, the answers, the blank PDF with its layout, and the font to write with. */
  { form, title, data, template, layout, fontBytes }: FillInput,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(template);
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes);
  const knownCodePoints = new Set(font.getCharacterSet());
  const replaceUnknownLetters = (rawText: string) => [...rawText].map((letter) => {
    if (knownCodePoints.has(letter.codePointAt(0)!)) return letter;
    const baseLetter = letter.normalize('NFD')[0];
    return knownCodePoints.has(baseLetter.codePointAt(0)!) ? baseLetter : '?';
  }).join('');

  const pages = doc.getPages();
  // The answers are drawn onto the page, so the original (misaligned) input widgets go away.
  for (const page of pages) {
    const annots = page.node.Annots();
    if (!annots) continue;
    const keep = annots.asArray().filter((ref) => doc.context.lookup(ref, PDFDict).get(PDFName.of('Subtype')) !== PDFName.of('Widget'));
    page.node.set(PDFName.of('Annots'), doc.context.obj(keep));
  }
  doc.catalog.delete(PDFName.of('AcroForm'));

  for (const { target, text, tick } of planMarks(form, data)) {
    const spot = typeof target === 'string' ? layout[target] : target;
    if (!spot) throw new Error(`Câmp necunoscut în PDF: ${JSON.stringify(target)}`);
    const page = pages[spot.page];
    if ('check' in spot) {
      if (!tick) throw new Error('Text pus într-o căsuță de bifat');
      const [centerX, centerY, halfSize] = spot.check;
      for (const slope of [1, -1]) {
        page.drawLine({
          start: { x: centerX - halfSize, y: centerY - halfSize * slope },
          end: { x: centerX + halfSize, y: centerY + halfSize * slope },
          thickness: 1.8, color: INK,
        });
      }
      continue;
    }
    const fullSize = Math.min(spot.size ?? SIZE, SIZE);
    const printableText = replaceUnknownLetters(text ?? '');
    const letters = [...printableText];
    const baselineY = spot.y + 2;
    if (spot.cells && letters.length <= spot.cells) {
      const cellWidth = spot.w / spot.cells;
      letters.forEach((letter, cellIndex) => {
        if (letter === ' ') return;
        const letterX = spot.x + cellWidth * (cellIndex + 0.5) - font.widthOfTextAtSize(letter, fullSize) / 2;
        page.drawText(letter, { x: letterX, y: baselineY, size: fullSize, font, color: INK });
      });
    } else {
      // Longer than the printed boxes (or a plain line): write continuously, shrinking to fit.
      const roomWidth = spot.w - 4;
      const maxSize = Math.min(fullSize, spot.cells ? 9 : SIZE);
      const size = Math.min(maxSize, (SIZE * roomWidth) / font.widthOfTextAtSize(printableText, SIZE));
      // Lift it above the little ticks between boxes.
      page.drawText(printableText, { x: spot.x + 2, y: spot.cells ? baselineY + 1.8 : baselineY, size, font, color: INK });
    }
  }
  if (form.pages) {
    const keptPages = form.pages(data);
    for (let pageIndex = pages.length - 1; pageIndex >= 0; pageIndex--) if (!keptPages.includes(pageIndex)) doc.removePage(pageIndex);
  }
  doc.setTitle(title);
  return doc.save();
}

import { PDFDocument, PDFDict, PDFName, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { getAllFields, resolve } from './model';
import { validateDate } from './validators';
import type { Data, Form, Layout, Target } from './types';

export type Mark = { target: Target; text?: string; tick?: boolean };

const INK = rgb(0.04, 0.1, 0.45);
const SIZE = 10.5;

/** What to write where: [{ target, text } | { target, tick: true }]. */
export function planMarks(form: Form, data: Data): Mark[] {
  const marks: Mark[] = [];
  for (const field of getAllFields(form)) {
    const value = resolve(form, field, data);
    if (value == null || value === '') continue;
    if (field.options) {
      const chosen = Array.isArray(value) ? value : [String(value)];
      for (const o of field.options) if (o.pdf && chosen.includes(o.value)) marks.push({ target: o.pdf, tick: true });
    }
    if (!field.pdf) continue;
    let text = String(value).normalize('NFC').trim();
    if (field.type === 'date') {
      if (validateDate(text)) continue; // half-typed
      const [y, m, d] = text.split('-');
      text = field.long ? `${d}.${m}.${y}` : d + m + y.slice(2);
    } else if (field.check === 'iban' || field.check === 'phone') {
      text = text.replace(/[\s.\-()]/g, '').toUpperCase();
    } else if (field.check !== 'email' && !field.options) {
      text = text.toLocaleUpperCase('ro');
    }
    if (text) marks.push({ target: field.pdf, text });
  }
  for (const printedEntry of form.printed ?? []) {
    if ('tick' in printedEntry) {
      if (printedEntry.when(data)) marks.push({ target: printedEntry.tick, tick: true });
      continue;
    }
    const printedValue = printedEntry.get(data);
    // Yes or no is never written out: a box to tick has its own `tick` entry.
    if (printedValue == null || typeof printedValue === 'boolean') continue;
    // Written like a typed answer: in capitals, as the paper's own lines are.
    const text = (Array.isArray(printedValue) ? printedValue.join(', ') : printedValue).normalize('NFC').trim().toLocaleUpperCase('ro');
    if (text) marks.push({ target: printedEntry.pdf, text });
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

export async function fillPdf({ form, title, data, template, layout, fontBytes }: FillInput): Promise<Uint8Array<ArrayBuffer>> {
  const doc = await PDFDocument.load(template);
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes);
  const known = new Set(font.getCharacterSet());
  const isKnownLetter = (letter: string) => {
    const codePoint = letter.codePointAt(0);
    return codePoint != null && known.has(codePoint);
  };
  const replaceUnknownLetters = (s: string) => [...s].map((c) => {
    if (isKnownLetter(c)) return c;
    const base = c.normalize('NFD')[0];
    return isKnownLetter(base) ? base : '?';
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
      const [cx, cy, r] = spot.check;
      for (const s of [1, -1]) {
        page.drawLine({ start: { x: cx - r, y: cy - r * s }, end: { x: cx + r, y: cy + r * s }, thickness: 1.8, color: INK });
      }
      continue;
    }
    const full = Math.min(spot.size ?? SIZE, SIZE);
    const str = replaceUnknownLetters(text ?? '');
    const chars = [...str];
    const y = spot.y + 2;
    if (spot.cells && chars.length <= spot.cells) {
      const pitch = spot.w / spot.cells;
      chars.forEach((c, i) => {
        if (c === ' ') return;
        page.drawText(c, { x: spot.x + pitch * (i + 0.5) - font.widthOfTextAtSize(c, full) / 2, y, size: full, font, color: INK });
      });
    } else {
      // Longer than the printed boxes (or a plain line): write continuously, shrinking to fit.
      const room = spot.w - 4;
      const max = Math.min(full, spot.cells ? 9 : SIZE);
      const size = Math.min(max, (SIZE * room) / font.widthOfTextAtSize(str, SIZE));
      // Lift it above the little ticks between boxes.
      page.drawText(str, { x: spot.x + 2, y: spot.cells ? y + 1.8 : y, size, font, color: INK });
    }
  }
  if (form.pages) {
    const keep = form.pages(data);
    for (let i = pages.length - 1; i >= 0; i--) if (!keep.includes(i)) doc.removePage(i);
  }
  doc.setTitle(title);
  // pdf-lib types its bytes as backed by any buffer. A copy is backed by a plain ArrayBuffer, which is what `Blob` takes.
  return new Uint8Array(await doc.save());
}

import { PDFDocument, PDFDict, PDFName, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { getAllFields, resolve } from './model';
import { validateDate, type validators } from './validators';
import type { Data, Field, Form, Layout, Target } from './types';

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
    const text = formatForPdf(field, String(value).normalize('NFC').trim());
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
    const text = formatTypedText((Array.isArray(printedValue) ? printedValue.join(', ') : printedValue).normalize('NFC').trim(), printedEntry.writtenAs, false);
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
    const base = c.normalize('NFD').at(0);
    return base != null && isKnownLetter(base) ? base : '?';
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
    const page = pages.at(spot.page);
    if (page == null) throw new Error(`Pagina ${spot.page} nu există în PDF: ${JSON.stringify(target)}`);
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
      const firstCell = spot.align === 'right' ? spot.cells - chars.length : 0;
      chars.forEach((c, i) => {
        if (c === ' ') return;
        page.drawText(c, { x: spot.x + pitch * (firstCell + i + 0.5) - font.widthOfTextAtSize(c, full) / 2, y, size: full, font, color: INK });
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

/**
 * Writes an answer the way the paper form expects it. Returns null for a date that is still half-typed, which must not be written.
 */
function formatForPdf(
  /** The question the answer is for. */
  field: Field,
  /** The answer, trimmed and in NFC. */
  answerText: string,
): string | null {
  switch (field.type) {
    case 'date': {
      if (validateDate(answerText)) return null;
      // validateDate passed, so the text is YYYY-MM-DD.
      const year = answerText.slice(0, 4);
      const month = answerText.slice(5, 7);
      const day = answerText.slice(8, 10);
      return field.long ? `${day}.${month}.${year}` : day + month + year.slice(2);
    }
    case undefined:
    case 'text':
    case 'select':
    case 'choice':
    case 'multi':
    case 'check':
    case 'heading':
    case 'note':
    case 'quick': return formatForPdfByCheck(field, answerText);
    default: {
      const unhandledType = field.type satisfies never;
      throw new Error(`Unhandled field type: ${String(unhandledType)}`);
    }
  }
}

/**
 * Writes an answer that is not a date the way its `check` asks: IBANs and phone numbers without separators, e-mails and chosen options as typed, the rest in capitals.
 */
function formatForPdfByCheck(
  /** The question the answer is for. */
  field: Field,
  /** The answer, trimmed and in NFC. */
  answerText: string,
): string {
  return formatTypedText(answerText, field.check, Boolean(field.options));
}

/**
 * Writes typed text the way the paper expects: IBANs and phone numbers without the separators people type in them,
 * e-mails and chosen options as they are, everything else in capitals as the paper's own lines are.
 */
function formatTypedText(
  /** The text, trimmed and in NFC. */
  typedText: string,
  /** The check of the question the text answers, or how printed text is written. */
  check: keyof typeof validators | undefined,
  /** Whether the text is the value of a chosen option, which is written as it is. */
  isChosenOption: boolean,
): string {
  switch (check) {
    case 'iban':
    case 'phone': return typedText.replace(/[\s.\-()]/g, '').toUpperCase();
    case 'email': return typedText;
    case undefined:
    case 'cnp':
    case 'date':
    case 'sector':
    case 'amount':
    case 'number': return isChosenOption ? typedText : typedText.toLocaleUpperCase('ro');
    default: {
      const unhandledCheck = check satisfies never;
      throw new Error(`Unhandled field check: ${String(unhandledCheck)}`);
    }
  }
}

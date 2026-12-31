import { PDFDocument, PDFDict, PDFName, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { getAllFields, resolve } from './model';
import { validateDate, type validators } from './validators';
import type { Data, Field, Form, Layout, Target } from './types';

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
    if (value == null || value === '') continue;
    if (field.options) {
      const chosen = Array.isArray(value) ? value : [String(value)];
      for (const option of field.options) if (option.pdf && chosen.includes(option.value)) marks.push({ target: option.pdf, tick: true });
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

/**
 * Writes the answers onto the blank PDF and returns the filled one.
 */
export async function fillPdf(
  /** The form, the answers, the blank PDF with its layout, and the font to write with. */
  { form, title, data, template, layout, fontBytes }: FillInput,
): Promise<Uint8Array<ArrayBuffer>> {
  const doc = await PDFDocument.load(template);
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes);
  const knownCodePoints = new Set(font.getCharacterSet());
  const isKnownLetter = (letter: string) => {
    const codePoint = letter.codePointAt(0);
    return codePoint != null && knownCodePoints.has(codePoint);
  };
  const replaceUnknownLetters = (rawText: string) => [...rawText].map((letter) => {
    if (isKnownLetter(letter)) return letter;
    const baseLetter = letter.normalize('NFD').at(0);
    return baseLetter != null && isKnownLetter(baseLetter) ? baseLetter : '?';
  }).join('');

  const pages = doc.getPages();
  // The answers are drawn onto the page, so the original (misaligned) input widgets go away.
  for (const page of pages) {
    const annots = page.node.Annots();
    if (!annots) continue;
    const keptAnnotations = annots.asArray().filter((annotationRef) => doc.context.lookup(annotationRef, PDFDict).get(PDFName.of('Subtype')) !== PDFName.of('Widget'));
    page.node.set(PDFName.of('Annots'), doc.context.obj(keptAnnotations));
  }
  doc.catalog.delete(PDFName.of('AcroForm'));

  for (const { target, text, tick } of planMarks(form, data)) {
    const spot = typeof target === 'string' ? layout[target] : target;
    if (!spot) throw new Error(`Câmp necunoscut în PDF: ${JSON.stringify(target)}`);
    const page = pages.at(spot.page);
    if (page == null) throw new Error(`Pagina ${spot.page} nu există în PDF: ${JSON.stringify(target)}`);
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
      const firstCell = spot.align === 'right' ? spot.cells - letters.length : 0;
      letters.forEach((letter, letterIndex) => {
        if (letter === ' ') return;
        const letterX = spot.x + cellWidth * (firstCell + letterIndex + 0.5) - font.widthOfTextAtSize(letter, fullSize) / 2;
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

// Text helpers for the parts of this form where several answers are written as one text.

/** Splits a text over at most `count` lines, never dropping anything. Lines only get longer than `width` if they have to. */
export function wrap(text: string, count: number, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  for (let limit = width; ; limit++) {
    const lines: string[] = [];
    for (const word of words) {
      const last = lines.at(-1);
      if (last !== undefined && last.length + 1 + word.length <= limit) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    if (lines.length <= count) return lines;
  }
}

export const endSentence = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);

/** 2024-03-05 -> 05.03.2024 */
export const formatDate = (iso = '') => iso.split('-').reverse().join('.');

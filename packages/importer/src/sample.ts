// A stand-in form that writes something in every place, to check positions by eye. No Node APIs: the inspector runs it in the browser.
import type { Data, Field, Form, Layout, Target, TextSpot } from '@formulare/engine/types';

/** `extra`: places a form gives inline (`pdf: {page, x, y, w}`) instead of naming one in layout.json. */
export function sampleFill(layout: Layout, extra: TextSpot[] = []): { form: Form; data: Data } {
  const fields: Field[] = [];
  const data: Data = {};
  const text = (key: string, pdf: Target, cells?: number) => {
    fields.push({ key, label: key, pdf });
    data[key] = 'Șț'.repeat(20).slice(0, cells ?? 6);
  };
  for (const [key, spot] of Object.entries(layout)) {
    if ('check' in spot) {
      fields.push({ key, label: key, type: 'choice', options: [{ value: 'x', label: 'x', pdf: key }] });
      data[key] = 'x';
    } else text(key, key, spot.cells);
  }
  extra.forEach((spot, i) => text(`inline_${i}`, spot, spot.cells));
  const form: Form = { prepare: [], fileName: () => '', defaults: () => ({}), attachments: () => [], after: () => [], steps: [{ group: '', title: '', sections: [{ fields }] }] };
  return { form, data };
}

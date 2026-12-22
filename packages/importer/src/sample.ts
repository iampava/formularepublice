// A stand-in form that writes something in every place, to check positions by eye. No Node APIs: the inspector runs it in the browser.
import type { Data, Field, Form, Layout } from '@formulare/engine/types';

export function sampleFill(layout: Layout): { form: Form; data: Data } {
  const fields = Object.entries(layout).map(([key, spot]): Field => ('check' in spot
    ? { key, label: key, type: 'choice', options: [{ value: 'x', label: 'x', pdf: key }] }
    : { key, label: key, pdf: key }));
  const data = Object.fromEntries(Object.entries(layout).map(([key, spot]) => [key, 'check' in spot ? 'x' : 'Șț'.repeat(20).slice(0, spot.cells ?? 6)]));
  const form: Form = { prepare: [], fileName: () => '', defaults: () => ({}), attachments: () => [], after: () => [], steps: [{ group: '', title: '', sections: [{ fields }] }] };
  return { form, data };
}

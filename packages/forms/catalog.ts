// Every folder in forms/ is a form. Nothing to register by hand.
import { z } from 'zod';
import { metaSchema } from '@formulare/engine/schemas';
import type { Meta } from '@formulare/engine/types';
import { indexFilesByFormId } from './form-files';

const metaByFormId = indexFilesByFormId(import.meta.glob<unknown>('./forms/*/meta.json', { eager: true, import: 'default' }));
const previewUrlByFormId = indexFilesByFormId(import.meta.glob<unknown>('./forms/*/preview.webp', { eager: true, query: '?url', import: 'default' }));

const previewUrlSchema = z.string().optional();

/** What a page needs to know to list or link to a form; does not load the form itself. */
export interface Entry extends Meta { id: string; /** Picture of the first page. */ preview?: string }

/** Every form, sorted by title. */
export const catalog: Entry[] = [...metaByFormId]
  .map(([formId, meta]) => ({ id: formId, preview: previewUrlSchema.parse(previewUrlByFormId.get(formId)), ...metaSchema.parse(meta) }))
  .sort((firstEntry, secondEntry) => firstEntry.title.localeCompare(secondEntry.title, 'ro'));

// Loads one form on demand, checking every file instead of trusting what the import says it holds.
// A form is written either as a form spec (form.json) or, until every form has moved to the spec, as code (form.ts).
import { z } from 'zod';
import { compileFormSpec } from '@formulare/engine/compile-form-spec';
import { formSchema } from '@formulare/engine/form-schema';
import { formSpecSchema } from '@formulare/engine/form-spec';
import { layoutSchema } from '@formulare/engine/schemas';
import type { Form, Layout } from '@formulare/engine/types';
import { indexFilesByFormId } from './form-files';

type FileLoader = () => Promise<unknown>;

const loadFormSpecByFormId = indexFilesByFormId(import.meta.glob<unknown>('./forms/*/form.json', { import: 'default' }));
const loadFormModuleByFormId = indexFilesByFormId(import.meta.glob<unknown>('./forms/*/form.ts', { import: 'default' }));
const loadLayoutByFormId = indexFilesByFormId(import.meta.glob<unknown>('./forms/*/layout.json', { import: 'default' }));
const loadTemplateUrlByFormId = indexFilesByFormId(import.meta.glob<unknown>('./forms/*/template.pdf', { query: '?url', import: 'default' }));

const templateUrlSchema = z.string().min(1);

/** Everything needed to fill in a form. */
export interface LoadedForm {
  form: Form;
  /** Where each answer goes on the PDF. */
  layout: Layout;
  /** The blank PDF. */
  templateUrl: string;
}

/** Loads a form's questions, its layout and the URL of its blank PDF. Returns null when no form has this id. */
export async function loadForm(
  /** The form's folder name in forms/. */
  formId: string,
): Promise<LoadedForm | null> {
  const loadQuestions = getQuestionsLoader(formId);
  if (loadQuestions == null) return null;
  const [form, layoutFile, templateUrl] = await Promise.all([
    loadQuestions(),
    getFileLoader(loadLayoutByFormId, formId, 'layout.json')(),
    getFileLoader(loadTemplateUrlByFormId, formId, 'template.pdf')(),
  ]);
  return { form, layout: layoutSchema.parse(layoutFile), templateUrl: templateUrlSchema.parse(templateUrl) };
}

/** What loads a form's questions, from its form.json or its form.ts. Null when the folder has neither; throws when it has both. */
function getQuestionsLoader(
  /** The form's folder name in forms/. */
  formId: string,
): (() => Promise<Form>) | null {
  const loadFormSpec = loadFormSpecByFormId.get(formId);
  const loadFormModule = loadFormModuleByFormId.get(formId);
  if (loadFormSpec != null && loadFormModule != null) throw new Error(`The form ${formId} has both a form.json and a form.ts; keep one`);
  if (loadFormSpec != null) return async () => compileFormSpec(formSpecSchema.parse(await loadFormSpec()));
  if (loadFormModule != null) return async () => formSchema.parse(await loadFormModule());
  return null;
}

/** The loader of a file every form must have; throws when the form's folder lacks it, since then the form is broken, not unknown. */
function getFileLoader(
  /** The loaders of one kind of file, by form id. */
  loadFileByFormId: Map<string, FileLoader>,
  /** The form's folder name in forms/. */
  formId: string,
  /** The file's name, for the error. */
  fileName: string,
): FileLoader {
  const loadFile = loadFileByFormId.get(formId);
  if (loadFile == null) throw new Error(`The form ${formId} has no ${fileName}`);
  return loadFile;
}

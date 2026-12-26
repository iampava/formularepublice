import { useState } from 'react';
import { Download as DownloadIcon, LoaderCircle, Paperclip } from 'lucide-react';
import fontUrl from '@formulare/engine/font.ttf?url';
import { getStepErrors } from '@formulare/engine/model';
import type { Data, Form, Layout } from '@formulare/engine/types';
import type { AppEntry } from './FormApp';
import { Button } from '@/components/ui/button';

interface ReviewProps {
  entry: AppEntry;
  form: Form;
  layout: Layout;
  templateUrl: string;
  data: Data;
  path: number[];
  onFix: (step: number, fieldKey: string) => void;
  /** Last questions, asked before the download button. */
  children: React.ReactNode;
}

/** The last screen: what is still missing, the download, and what to do with the printed form. */
export function Review({ path, onFix, children, ...downloadProps }: ReviewProps) {
  const { form, data } = downloadProps;
  const problems = path
    .map((stepIndex) => ({ stepIndex, step: form.steps[stepIndex], errors: getStepErrors(form.steps[stepIndex], data) }))
    .filter((problem) => !problem.step.final && problem.errors.length);
  const attachments = form.attachments(data);
  return (
    <>
      {problems.length > 0 && (
        <section className="rounded-3xl bg-orange/10 p-6">
          <h2 className="text-2xl font-semibold">Mai lipsește ceva</h2>
          <p className="mt-1">Puteți descărca documentul și așa și completa restul de mână.</p>
          <ul className="mt-4 grid gap-3">
            {problems.map(({ stepIndex, step, errors }) => (
              <li key={stepIndex}>
                <button type="button" className="min-h-11 text-left font-semibold underline underline-offset-4" onClick={() => onFix(stepIndex, errors[0].field.key)}>{step.title}</button>
                <span className="block text-sm text-muted-foreground">{errors.map((fieldError) => formatForSentence(fieldError.field.label)).join(', ')}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {children}
      <Download {...downloadProps} complete={problems.length === 0} />
      <section>
        <h2 className="text-2xl font-semibold">Ce urmează</h2>
        <ol className="mt-5 grid gap-4">
          {form.after(data).map((text, textIndex) => (
            <li key={text} className="flex gap-4">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary font-semibold text-primary" aria-hidden>{textIndex + 1}</span>
              <span className="pt-1">{text}</span>
            </li>
          ))}
        </ol>
      </section>
      {attachments.length > 0 && (
        <section>
          <h2 className="text-2xl font-semibold">De pus la dosar</h2>
          <ul className="mt-5 grid gap-3">
            {attachments.map((text) => <li key={text} className="flex gap-3"><Paperclip className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />{text}</li>)}
          </ul>
          <p className="mt-4 text-sm text-muted-foreground">Instituția poate cere și alte documente.</p>
        </section>
      )}
    </>
  );
}

type DownloadProps = Omit<ReviewProps, 'path' | 'onFix' | 'children'> & { complete: boolean };

function Download({ entry, form, layout, templateUrl, data, complete }: DownloadProps) {
  const [downloadState, setDownloadState] = useState<{ status: 'idle' | 'working' | 'failed' } | { status: 'done'; pdfUrl: string }>({ status: 'idle' });
  const downloadPdf = async () => {
    setDownloadState({ status: 'working' });
    try {
      const [{ fillPdf }, template, fontBytes] = await Promise.all([import('@formulare/engine/pdf'), fetchBytes(templateUrl), fetchBytes(fontUrl)]);
      const pdf = await fillPdf({ form, title: entry.title, data, layout, template, fontBytes });
      const pdfUrl = URL.createObjectURL(new Blob([pdf as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = pdfUrl;
      link.download = convertToFileName(form.fileName(data));
      link.click();
      setDownloadState({ status: 'done', pdfUrl });
    } catch (error) {
      console.error(error);
      setDownloadState({ status: 'failed' });
    }
  };
  return (
    <section className="relative overflow-hidden rounded-3xl bg-primary p-7 text-primary-foreground sm:p-9">
      {entry.preview && <img src={entry.preview} alt="" className="paper absolute top-8 -right-10 w-52 rotate-6 rounded-sm max-sm:hidden" />}
      <div className="relative sm:max-w-[60%]">
        <h2 className="text-3xl font-bold">{complete ? 'Documentul e gata' : 'Documentul, cât ați completat'}</h2>
        <p className="mt-2 text-lg">Formularul oficial, cu răspunsurile dvs.</p>
        <Button type="button" variant="secondary" className="mt-6 h-14 rounded-full bg-white text-lg has-[>svg]:px-7 font-semibold text-primary hover:bg-secondary" disabled={downloadState.status === 'working'} onClick={downloadPdf}>
          {downloadState.status === 'working' ? <LoaderCircle className="size-5 animate-spin" /> : <DownloadIcon className="size-5" />}Descarcă PDF-ul
        </Button>
        <p role="status" className="mt-4 empty:hidden">
          {downloadState.status === 'done' && <>PDF-ul a fost descărcat. <a className="font-semibold underline underline-offset-4" href={downloadState.pdfUrl} target="_blank" rel="noreferrer">Deschideți-l într-o filă nouă</a></>}
          {downloadState.status === 'failed' && 'PDF-ul nu a putut fi generat. Verificați conexiunea la internet și încercați din nou.'}
        </p>
      </div>
    </section>
  );
}

/** "Data emiterii" reads as "data emiterii" inside a list; CNP and IBAN stay as they are. */
function formatForSentence(
  /** The question's label. */
  label: string,
): string {
  return label === label.toUpperCase() ? label : label.charAt(0).toLocaleLowerCase('ro') + label.slice(1);
}

/** Downloads a file and returns its bytes. */
async function fetchBytes(
  /** The address of the file. */
  fileUrl: string,
): Promise<ArrayBuffer> {
  const response = await fetch(fileUrl);
  if (!response.ok) throw new Error(`${fileUrl}: ${response.status}`);
  return response.arrayBuffer();
}

/** A file name without diacritics or spaces, ending in .pdf. */
function convertToFileName(
  /** The name the form gives the document. */
  name: string,
): string {
  return `${name.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w-]+/g, '-').replace(/-+/g, '-').toLowerCase()}.pdf`;
}

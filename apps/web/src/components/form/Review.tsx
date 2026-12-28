import { useState } from 'react';
import { Download as DownloadIcon, LoaderCircle, Paperclip } from 'lucide-react';
import fontUrl from '@formulare/engine/font.ttf?url';
import { getStepErrors } from '@formulare/engine/model';
import { removeDiacritics } from '@formulare/engine/text';
import type { Data, Form, Layout } from '@formulare/engine/types';
import type { FillerEntry } from './FormFiller';
import { Button } from '@/components/ui/button';
import type { PathScreen } from '@/lib/steps';

/** "Data emiterii" reads as "data emiterii" inside a list; CNP and IBAN stay as they are. */
const formatForSentence = (label: string) => (label === label.toUpperCase() ? label : label.charAt(0).toLocaleLowerCase('ro') + label.slice(1));

interface ReviewProps {
  entry: FillerEntry;
  form: Form;
  layout: Layout;
  templateUrl: string;
  data: Data;
  /** The screens that apply to the user, in order. */
  pathScreens: PathScreen[];
  onFix: (step: number, fieldKey: string) => void;
  /** Last questions, asked before the download button. */
  children: React.ReactNode;
}

export function Review({ pathScreens, onFix, children, ...props }: ReviewProps) {
  const { form, data } = props;
  const problems = pathScreens.flatMap(({ stepIndex, step }) => {
    const errors = getStepErrors(step, data);
    const [firstError] = errors;
    return step.final || firstError == null ? [] : [{ stepIndex, step, errors, firstError }];
  });
  const attachments = form.attachments(data);
  return (
    <>
      {problems.length > 0 && (
        <section className="rounded-3xl bg-orange/10 p-6">
          <h2 className="text-2xl font-semibold">Mai lipsește ceva</h2>
          <p className="mt-1">Puteți descărca documentul și așa și completa restul de mână.</p>
          <ul className="mt-4 grid gap-3">
            {problems.map(({ stepIndex, step, errors, firstError }) => (
              <li key={stepIndex}>
                <button type="button" className="min-h-11 text-left font-semibold underline underline-offset-4" onClick={() => onFix(stepIndex, firstError.field.key)}>{step.title}</button>
                <span className="block text-sm text-muted-foreground">{errors.map((e) => formatForSentence(e.field.label)).join(', ')}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {children}
      <Download {...props} complete={problems.length === 0} />
      <section>
        <h2 className="text-2xl font-semibold">Ce urmează</h2>
        <ol className="mt-5 grid gap-4">
          {form.after(data).map((text, i) => (
            <li key={text} className="flex gap-4">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary font-semibold text-primary" aria-hidden>{i + 1}</span>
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

const fetchBytes = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.arrayBuffer();
};
const convertToFileName = (name: string) => `${removeDiacritics(name).replace(/[^\w-]+/g, '-').replace(/-+/g, '-').toLowerCase()}.pdf`;

/** Where the download is: not started, making the PDF, failed, or done with a link to the PDF. */
type DownloadState = { status: 'idle' | 'working' | 'failed' } | { status: 'done'; url: string };

type DownloadProps = Omit<ReviewProps, 'pathScreens' | 'onFix' | 'children'> & { complete: boolean };

function Download({ entry, form, layout, templateUrl, data, complete }: DownloadProps) {
  const [downloadState, setDownloadState] = useState<DownloadState>({ status: 'idle' });
  const run = async () => {
    setDownloadState({ status: 'working' });
    try {
      const [{ fillPdf }, template, fontBytes] = await Promise.all([import('@formulare/engine/pdf'), fetchBytes(templateUrl), fetchBytes(fontUrl)]);
      const pdf = await fillPdf({ form, title: entry.title, data, layout, template, fontBytes });
      const url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = convertToFileName(form.fileName(data));
      link.click();
      setDownloadState({ status: 'done', url });
    } catch (e) {
      console.error(e);
      setDownloadState({ status: 'failed' });
    }
  };
  return (
    <section className="relative overflow-hidden rounded-3xl bg-primary p-7 text-primary-foreground sm:p-9">
      {entry.preview && <img src={entry.preview} alt="" className="paper absolute top-8 -right-10 w-52 rotate-6 rounded-sm max-sm:hidden" />}
      <div className="relative sm:max-w-[60%]">
        <h2 className="text-3xl font-bold">{complete ? 'Documentul e gata' : 'Documentul, cât ați completat'}</h2>
        <p className="mt-2 text-lg">Formularul oficial, cu răspunsurile dvs.</p>
        <Button type="button" variant="secondary" className="mt-6 h-14 rounded-full bg-white text-lg has-[>svg]:px-7 font-semibold text-primary hover:bg-secondary" disabled={downloadState.status === 'working'} onClick={run}>
          {downloadState.status === 'working' ? <LoaderCircle className="size-5 animate-spin" /> : <DownloadIcon className="size-5" />}Descarcă PDF-ul
        </Button>
        <p role="status" className="mt-4 empty:hidden">
          {renderDownloadStatus(downloadState)}
        </p>
      </div>
    </section>
  );
}

/**
 * Tells how the download went. Nothing while it has not finished.
 */
function renderDownloadStatus(
  /** Where the download is. */
  downloadState: DownloadState,
) {
  switch (downloadState.status) {
    case 'idle':
    case 'working': return null;
    case 'done': return <>PDF-ul a fost descărcat. <a className="font-semibold underline underline-offset-4" href={downloadState.url} target="_blank" rel="noreferrer">Deschideți-l într-o filă nouă</a></>;
    case 'failed': return 'PDF-ul nu a putut fi generat. Verificați conexiunea la internet și încercați din nou.';
    default: {
      const unhandledState = downloadState satisfies never;
      console.error({ state: unhandledState }, 'Forgot to render a download state');
      return null;
    }
  }
}

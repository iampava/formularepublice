import { useState } from 'react';
import { CircleAlert, Download as DownloadIcon, LoaderCircle } from 'lucide-react';
import fontUrl from '@formulare/engine/font.ttf?url';
import { getStepErrors } from '@formulare/engine/model';
import { removeDiacritics } from '@formulare/common/text';
import type { Data, Form, Layout } from '@formulare/engine/types';
import type { FillerEntry } from './FormFiller';
import { Button } from '@/components/ui/button';
import type { PathScreen } from '@/lib/steps';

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

/** The last screen: what is still missing, and the download. */
export function Review({ pathScreens, onFix, children, ...downloadProps }: ReviewProps) {
  const { data } = downloadProps;
  const problems = pathScreens.flatMap(({ stepIndex, step }) => {
    const errors = getStepErrors(step, data);
    const [firstError] = errors;
    return step.final || firstError == null ? [] : [{ stepIndex, step, errors, firstError }];
  });
  return (
    <>
      {problems.length > 0 && (
        <section className="panel bg-orange/10">
          <h2 className="section-title">Mai lipsește ceva</h2>
          <p className="mt-2">Puteți descărca documentul și așa și completa restul de mână.</p>
          <ul className="mt-4 grid gap-4">
            {problems.map(({ stepIndex, step, errors, firstError }) => (
              <li key={stepIndex}>
                <button type="button" className="min-h-11 text-left font-semibold text-link" onClick={() => onFix(stepIndex, firstError.field.key)}>{step.title}</button>
                <span className="block text-muted-foreground">{errors.map((fieldError) => formatForSentence(fieldError.field.label)).join(', ')}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {children}
      <Download {...downloadProps} complete={problems.length === 0} />
    </>
  );
}

/** Where the download is: not started, making the PDF, failed, or done with a link to the PDF. */
type DownloadState = { status: 'idle' | 'working' | 'failed' } | { status: 'done'; pdfUrl: string };

type DownloadProps = Omit<ReviewProps, 'pathScreens' | 'onFix' | 'children'> & { complete: boolean };

function Download({ entry, form, layout, templateUrl, data, complete }: DownloadProps) {
  const [downloadState, setDownloadState] = useState<DownloadState>({ status: 'idle' });
  const downloadPdf = async () => {
    setDownloadState({ status: 'working' });
    try {
      const [{ fillPdf }, template, fontBytes] = await Promise.all([import('@formulare/engine/pdf'), fetchBytes(templateUrl), fetchBytes(fontUrl)]);
      const pdf = await fillPdf({ form, title: entry.title, data, layout, template, fontBytes });
      const pdfUrl = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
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
    <section className="relative overflow-hidden panel on-primary">
      {entry.preview && <img src={entry.preview} alt="" className="paper absolute top-8 -right-10 w-52 rotate-6 max-sm:hidden" />}
      <div className="relative sm:max-w-[60%]">
        <h2 className="section-title">{complete ? 'Documentul e gata' : 'Documentul, cât ați completat'}</h2>
        <p className="mt-2 text-lg">Formularul oficial, cu răspunsurile dvs.</p>
        <Button type="button" variant="inverse" className="mt-6" disabled={downloadState.status === 'working'} onClick={downloadPdf}>
          {downloadState.status === 'working' ? <LoaderCircle className="animate-spin" /> : <DownloadIcon />}Descarcă PDF-ul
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
    case 'done': return <>PDF-ul a fost descărcat. <a className="font-semibold text-link-quiet" href={downloadState.pdfUrl} target="_blank" rel="noreferrer">Deschideți-l într-o filă nouă</a></>;
    case 'failed': return <span className="flex gap-2"><CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />PDF-ul nu a putut fi generat. Verificați conexiunea la internet și încercați din nou.</span>;
    default: {
      const unhandledState = downloadState satisfies never;
      console.error({ state: unhandledState }, 'Forgot to render a download state');
      return null;
    }
  }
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
  return `${removeDiacritics(name).replace(/[^\w-]+/g, '-').replace(/-+/g, '-').toLowerCase()}.pdf`;
}

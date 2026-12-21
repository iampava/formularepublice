import { useState } from 'react';
import { Download as DownloadIcon, LoaderCircle } from 'lucide-react';
import fontUrl from '@formulare/engine/font.ttf?url';
import { stepErrors } from '@formulare/engine/model';
import type { Data, Form, Layout } from '@formulare/engine/types';
import type { Entry } from '@formulare/forms';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const Title = ({ children }: { children: string }) => <CardHeader><CardTitle className="font-heading text-lg"><h2>{children}</h2></CardTitle></CardHeader>;

/** "Data emiterii" reads as "data emiterii" inside a list; CNP and IBAN stay as they are. */
const inSentence = (label: string) => (label === label.toUpperCase() ? label : label.charAt(0).toLocaleLowerCase('ro') + label.slice(1));

interface ReviewProps { form: Form; data: Data; path: number[]; onFix: (step: number, fieldKey: string) => void }

export function Review({ form, data, path, onFix }: ReviewProps) {
  const problems = path.map((i) => ({ i, step: form.steps[i], errors: stepErrors(form.steps[i], data) })).filter((p) => !p.step.final && p.errors.length);
  const attachments = form.attachments(data);
  return (
    <>
      {problems.length > 0 && (
        <Card className="gap-3 border-orange shadow-none">
          <Title>Mai lipsește ceva</Title>
          <CardContent>
            <p>Puteți descărca cererea și așa și completa restul de mână.</p>
            <ul className="mt-3 list-disc space-y-1.5 pl-5">
              {problems.map(({ i, step, errors }) => (
                <li key={i}>
                  <button type="button" className="text-left font-medium text-primary underline underline-offset-4" onClick={() => onFix(i, errors[0].field.key)}>{step.title}</button>
                  <span className="block text-sm text-muted-foreground">{errors.map((e) => inSentence(e.field.label)).join(', ')}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      <Card className="gap-3 shadow-none">
        <Title>După descărcare</Title>
        <CardContent>
          <ul className="list-disc space-y-1 pl-5">{form.after(data).map((t) => <li key={t}>{t}</li>)}</ul>
          {attachments.length > 0 && (
            <>
              <h3 className="mt-5 mb-1.5 font-semibold">De pus la dosar</h3>
              <ul className="list-disc space-y-1 pl-5">{attachments.map((t) => <li key={t}>{t}</li>)}</ul>
              <p className="mt-2 text-sm text-muted-foreground">Instituția poate cere și alte documente.</p>
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
}

const bytes = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.arrayBuffer();
};
const toFileName = (name: string) => `${name.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w-]+/g, '-').replace(/-+/g, '-').toLowerCase()}.pdf`;

interface DownloadProps { entry: Entry; form: Form; layout: Layout; templateUrl: string; data: Data }

Review.Download = function Download({ entry, form, layout, templateUrl, data }: DownloadProps) {
  const [state, setState] = useState<{ status: 'idle' | 'working' | 'failed' } | { status: 'done'; url: string }>({ status: 'idle' });
  const run = async () => {
    setState({ status: 'working' });
    try {
      const [{ fillPdf }, template, fontBytes] = await Promise.all([import('@formulare/engine/pdf'), bytes(templateUrl), bytes(fontUrl)]);
      const pdf = await fillPdf({ form, title: entry.title, data, layout, template, fontBytes });
      const url = URL.createObjectURL(new Blob([pdf as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = toFileName(form.fileName(data));
      link.click();
      setState({ status: 'done', url });
    } catch (e) {
      console.error(e);
      setState({ status: 'failed' });
    }
  };
  return (
    <div className="py-2">
      <Button type="button" size="lg" className="h-14 w-full px-8 text-lg sm:w-auto" disabled={state.status === 'working'} onClick={run}>
        {state.status === 'working' ? <LoaderCircle className="animate-spin" /> : <DownloadIcon />}Descarcă cererea completată
      </Button>
      <p role="status" className="mt-3 empty:hidden">
        {state.status === 'done' && <>PDF-ul a fost descărcat. <a className="text-primary underline underline-offset-4" href={state.url} target="_blank" rel="noreferrer">Deschide-l într-o filă nouă</a></>}
        {state.status === 'failed' && 'PDF-ul nu a putut fi generat. Verificați conexiunea la internet și încercați din nou.'}
      </p>
    </div>
  );
};

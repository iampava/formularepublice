import { useEffect, useState } from 'react';
import { ArrowLeft, CircleAlert, LoaderCircle } from 'lucide-react';
import { keepFittingAnswers } from '@formulare/engine/model';
import type { Form } from '@formulare/engine/types';
import { type Entry, type LoadedForm, loadForm } from '@formulare/forms';
import { clearProgress, loadProgress, type Progress } from '@/lib/storage';
import { Wizard } from './Wizard';

export type FillerEntry = Pick<Entry, 'id' | 'title' | 'institution' | 'preview'>;

/** Where the page is: loading the form, unable to load it, or filling it in. */
type FillerState = { status: 'loading' | 'failed' | 'missing' } | { status: 'filling'; loadedForm: LoadedForm };

/** Loads the form and fills it in, picking up the progress saved in this tab. */
export function FormFiller({ entry, formPath }: {
  entry: FillerEntry;
  /** The page that describes the form, where "Înapoi" from the first screen leads. */
  formPath: string;
}) {
  const [fillerState, setFillerState] = useState<FillerState>({ status: 'loading' });
  const [round, setRound] = useState(0);

  useEffect(() => {
    loadForm(entry.id).then(
      (loadedForm) => setFillerState(loadedForm == null ? { status: 'missing' } : { status: 'filling', loadedForm }),
      () => setFillerState({ status: 'failed' }),
    );
  }, [entry.id]);

  switch (fillerState.status) {
    case 'filling': {
      const { loadedForm } = fillerState;
      return (
        <Wizard
          key={round}
          entry={entry}
          {...loadedForm}
          initial={getStartingProgress(entry.id, loadedForm.form)}
          onReset={() => {
            clearProgress(entry.id);
            setRound(round + 1);
          }}
          onExit={() => window.location.replace(formPath)}
        />
      );
    }
    case 'loading':
      return (
        <main className="page-container page-top flex items-center gap-3 text-lg text-muted-foreground">
          <LoaderCircle className="size-6 animate-spin" aria-hidden />Se încarcă formularul…
        </main>
      );
    case 'failed':
      return <FillerProblem formPath={formPath} message="Formularul nu s-a putut încărca. Verificați conexiunea și reîncărcați pagina." />;
    case 'missing':
      return <FillerProblem formPath={formPath} message="Formularul nu mai este disponibil pe site." />;
    default: {
      const unhandledState = fillerState satisfies never;
      console.error({ state: unhandledState }, 'Forgot to render a form filler state');
      return null;
    }
  }
}

/** Why the form can't be filled in, with the way back to its page. */
function FillerProblem({ formPath, message }: {
  /** The page that describes the form. */
  formPath: string;
  /** What went wrong, for the visitor. */
  message: string;
}) {
  return (
    <main className="page-container page-top">
      <p role="alert" className="flex gap-2 text-lg text-destructive"><CircleAlert className="mt-1 size-5 shrink-0" aria-hidden />{message}</p>
      <a className="mt-6 inline-flex min-h-11 items-center gap-2 font-semibold text-link" href={formPath}>
        <ArrowLeft className="size-5" aria-hidden />Înapoi la formular
      </a>
    </main>
  );
}

/** Where to start: at the progress saved in this tab if it still fits the form, otherwise at the beginning. */
function getStartingProgress(
  /** The form's folder name in packages/forms. */
  formId: string,
  /** The form as it is now. */
  form: Form,
): Progress {
  const savedProgress = loadProgress(formId);
  if (savedProgress == null || form.steps.at(savedProgress.step) == null) {
    return { data: form.defaults(), step: 0, visited: [] };
  }
  return { ...savedProgress, data: keepFittingAnswers(form, savedProgress.data) };
}

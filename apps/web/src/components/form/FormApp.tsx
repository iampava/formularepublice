import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Check, LoaderCircle, Lock } from 'lucide-react';
import { keepFittingAnswers } from '@formulare/engine/model';
import type { Form } from '@formulare/engine/types';
import { type Entry, type LoadedForm, loadForm } from '@formulare/forms';
import { Button } from '@/components/ui/button';
import { privacyPath } from '@/lib/paths';
import { clearProgress, loadProgress, type Progress } from '@/lib/storage';
import { Wizard } from './Wizard';

export type AppEntry = Pick<Entry, 'id' | 'title' | 'institution' | 'preview'>;

/** Where the page is: still at the start, loading the form, unable to load it, or filling it in. */
type AppState = { status: 'start' | 'loading' | 'failed' | 'missing' } | { status: 'filling'; loadedForm: LoadedForm };

/** The start of a form's page (also in the static HTML, for search engines), then the form itself. */
export default function FormApp({ entry, prepare }: { entry: AppEntry; prepare: string[] }) {
  const [appState, setAppState] = useState<AppState>({ status: 'start' });
  const [round, setRound] = useState(0);

  const start = useCallback(() => {
    setAppState({ status: 'loading' });
    loadForm(entry.id).then(
      (loadedForm) => setAppState(loadedForm == null ? { status: 'missing' } : { status: 'filling', loadedForm }),
      () => setAppState({ status: 'failed' }),
    );
  }, [entry.id]);

  // Someone who refreshes in the middle continues where they were.
  useEffect(() => {
    if (loadProgress(entry.id)) start();
  }, [entry.id, start]);

  // While filling in, the texts about the form step aside (see global.css).
  useEffect(() => {
    document.documentElement.toggleAttribute('data-filling', appState.status === 'filling');
  }, [appState.status]);

  switch (appState.status) {
    case 'filling': {
      const { loadedForm } = appState;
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
          onExit={() => setAppState({ status: 'start' })}
        />
      );
    }
    // The start of the page, rendered below.
    case 'start':
    case 'loading':
    case 'failed':
    case 'missing': break;
    default: {
      const unhandledState = appState satisfies never;
      console.error({ state: unhandledState }, 'Forgot to render a form app state');
      break;
    }
  }

  return (
    <div className="mx-auto grid max-w-5xl items-center gap-14 px-5 pt-8 sm:pt-12 lg:grid-cols-[1.35fr_1fr]">
      <div>
        <p className="font-semibold text-primary">{entry.institution}</p>
        <h1 className="mt-2 text-4xl leading-[1.08] font-bold sm:text-5xl">{entry.title}</h1>
        <p className="mt-5 text-lg text-muted-foreground">Răspundeți la câteva întrebări, pe rând. La final primiți formularul oficial completat, gata de tipărit și semnat.</p>
        <h2 className="mt-9 text-xl font-semibold">Să aveți la îndemână</h2>
        <ul className="mt-4 grid gap-3">
          {prepare.map((item) => <li key={item} className="flex gap-3"><Check className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />{item}</li>)}
        </ul>
        <Button className="mt-10 h-16 rounded-full text-xl font-semibold has-[>svg]:px-10" disabled={appState.status === 'loading'} onClick={start}>
          Începe{appState.status === 'loading' ? <LoaderCircle className="size-6 animate-spin" /> : <ArrowRight className="size-6" />}
        </Button>
        {appState.status === 'failed' && <p role="alert" className="mt-4 text-destructive">Formularul nu s-a putut încărca. Verificați conexiunea și încercați din nou.</p>}
        {appState.status === 'missing' && <p role="alert" className="mt-4 text-destructive">Formularul nu mai este disponibil pe site.</p>}
        <p className="mt-5 flex gap-2 text-sm text-muted-foreground"><Lock className="mt-0.5 size-4 shrink-0" aria-hidden /><span>Datele rămân pe dispozitivul dvs. și dispar când închideți pagina. <a className="underline underline-offset-4 hover:text-foreground" href={privacyPath}>Ce se întâmplă cu datele dvs.</a></span></p>
      </div>
      {entry.preview && (
        <div className="relative hidden h-[30rem] overflow-hidden rounded-3xl bg-secondary lg:block">
          <img src={entry.preview} alt={`Prima pagină a formularului: ${entry.title}`} className="paper absolute top-12 left-10 w-[24rem] max-w-none rotate-2 rounded-sm" />
        </div>
      )}
    </div>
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

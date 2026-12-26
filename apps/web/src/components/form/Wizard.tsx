import { useEffect, useRef, useState } from 'react';
import { type FieldErrors, FormProvider, useForm } from 'react-hook-form';
import { ArrowLeft, ArrowRight, CircleAlert } from 'lucide-react';
import { isVisible, getStepErrors } from '@formulare/engine/model';
import type { Data, Form, Layout, Step } from '@formulare/engine/types';
import type { FillerEntry } from './FormFiller';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { getPathScreens, getStepAt } from '@/lib/steps';
import { type Progress, saveProgress } from '@/lib/storage';
import { Question } from './Question';
import { Review } from './Review';
import { Steps } from './Steps';

interface Props {
  entry: FillerEntry;
  form: Form;
  layout: Layout;
  templateUrl: string;
  initial: Progress;
  onReset: () => void;
  /** Back from the first screen. */
  onExit: () => void;
}

/** The form, one screen at a time, ending with the review and the download. */
export function Wizard({ entry, form, layout, templateUrl, initial, onReset, onExit }: Props) {
  const [currentStepIndex, setCurrentStepIndex] = useState(initial.step);
  const [visited, setVisited] = useState(new Set(initial.visited));
  const headingElement = useRef<HTMLHeadingElement>(null);
  const focusOnArrival = useRef<string>(undefined);

  const step = getStepAt(form.steps, currentStepIndex);
  const reactHookForm = useForm<Data>({
    defaultValues: initial.data,
    mode: 'onTouched',
    resolver: (values) => {
      const errors = convertToErrors(step, values);
      return Object.keys(errors).length ? { values: {}, errors } : { values, errors: {} };
    },
  });
  const data = reactHookForm.watch();
  const pathScreens = getPathScreens(form.steps, data);

  // Saved only once the visitor answers or moves, so opening the form and leaving doesn't count as having started it.
  const hasActed = useRef<boolean>(false);
  useEffect(() => {
    const answerSubscription = reactHookForm.watch(() => { hasActed.current = true; });
    return () => answerSubscription.unsubscribe();
  }, [reactHookForm]);
  useEffect(() => {
    if (hasActed.current) saveProgress(entry.id, { data, step: currentStepIndex, visited: [...visited] });
  }, [entry.id, data, currentStepIndex, visited]);

  const arrivedStepIndex = useRef(-1); // so that the first screen gets focus too
  useEffect(() => {
    if (arrivedStepIndex.current === currentStepIndex) return;
    arrivedStepIndex.current = currentStepIndex;
    const focusKey = focusOnArrival.current;
    focusOnArrival.current = undefined;
    if (focusKey) {
      void reactHookForm.trigger().then(() => reactHookForm.setFocus(focusKey));
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
      headingElement.current?.focus({ preventScroll: true });
    }
  }, [currentStepIndex, reactHookForm]);

  const goToStep = (stepIndex: number, focusKey?: string) => {
    hasActed.current = true;
    setVisited(new Set([...visited, currentStepIndex]));
    focusOnArrival.current = focusKey;
    reactHookForm.reset(reactHookForm.getValues()); // answers stay; "touched" and "submitted" start over for the new screen
    setCurrentStepIndex(stepIndex);
  };
  const goNext = () => goToStep(pathScreens.find(({ stepIndex }) => stepIndex > currentStepIndex)?.stepIndex ?? currentStepIndex);
  const goBack = () => {
    const previousStepIndex = pathScreens.findLast(({ stepIndex }) => stepIndex < currentStepIndex)?.stepIndex;
    if (previousStepIndex == null) onExit();
    else goToStep(previousStepIndex);
  };

  const problemCount = reactHookForm.formState.submitCount > 0 ? getStepErrors(step, data).length : 0;
  const sections = step.sections.map((section, sectionIndex) => section.fields.some((field) => isVisible(field, data)) && (
    // biome-ignore lint/suspicious/noArrayIndexKey: a step's sections are fixed, they never move or change
    <section key={sectionIndex}>
      {section.title && <h2 className="mb-6 section-title">{section.title}</h2>}
      <FieldGroup className="grid grid-cols-6 gap-x-4">
        {section.fields.filter((field) => isVisible(field, data)).map((field) => <Question key={field.key} field={field} data={data} />)}
      </FieldGroup>
    </section>
  ));
  return (
    <FormProvider {...reactHookForm}>
      <Steps pathScreens={pathScreens} currentStepIndex={currentStepIndex} activeGroup={step.group} visited={visited} data={data} onSelect={goToStep} />
      <main key={currentStepIndex} className="screen page-container page-top">
        <div className="max-w-2xl">
          <h1 ref={headingElement} tabIndex={-1} className="text-4xl leading-[1.1] font-bold outline-none sm:text-5xl">{step.title}</h1>
          {step.intro && <p className="mt-4 text-lg text-muted-foreground">{step.intro}</p>}
          <form noValidate className="mt-8 grid gap-12" onSubmit={reactHookForm.handleSubmit(goNext)}>
            {step.final ? <Review entry={entry} form={form} layout={layout} templateUrl={templateUrl} data={data} pathScreens={pathScreens} onFix={goToStep}>{sections}</Review> : sections}
            <div className={step.final ? undefined : 'actions'}>
              {problemCount > 0 && (
                <div role="alert" className="notice mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 bg-destructive/8">
                  <span className="flex gap-3"><CircleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />{problemCount === 1 ? 'Mai e un câmp de completat sau corectat.' : `Mai sunt ${problemCount} câmpuri de completat sau corectat.`}</span>
                  <button type="button" className="min-h-11 font-semibold text-link" onClick={goNext}>Completez mai târziu</button>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <Button type="button" variant="ghost" size="quiet" aria-label="Înapoi" className="max-sm:w-14 max-sm:bg-secondary max-sm:px-0 sm:-ml-6" onClick={goBack}><ArrowLeft /><span className="max-sm:hidden">Înapoi</span></Button>
                {!step.final && <Button type="submit" className="max-sm:flex-1">Continuă<ArrowRight /></Button>}
              </div>
            </div>
          </form>
          <button
            type="button"
            className="mt-8 min-h-11 text-muted-foreground text-link-quiet"
            onClick={() => window.confirm('Ștergeți toate datele introduse?') && onReset()}
          >
            Șterge datele introduse
          </button>
        </div>
      </main>
    </FormProvider>
  );
}

/** The step's errors in the shape react-hook-form expects from a resolver. */
function convertToErrors(
  /** The screen being filled in. */
  step: Step,
  /** The answers so far. */
  data: Data,
): FieldErrors<Data> {
  return Object.fromEntries(getStepErrors(step, data).map(({ field, error }) => [field.key, { type: 'validate', message: error }]));
}

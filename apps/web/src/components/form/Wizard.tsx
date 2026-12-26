import { useEffect, useRef, useState } from 'react';
import { type FieldErrors, FormProvider, useForm } from 'react-hook-form';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { isVisible, getStepErrors } from '@formulare/engine/model';
import type { Data, Form, Layout, Step } from '@formulare/engine/types';
import type { AppEntry } from './FormApp';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { type Progress, saveProgress } from '@/lib/storage';
import { Question } from './Question';
import { Review } from './Review';
import { Steps } from './Steps';

interface Props {
  entry: AppEntry;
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
  const [current, setCurrent] = useState(initial.step);
  const [visited, setVisited] = useState(new Set(initial.visited));
  const headingElement = useRef<HTMLHeadingElement>(null);
  const focusOnArrival = useRef<string>(undefined);

  const step = form.steps[current];
  const reactHookForm = useForm<Data>({
    defaultValues: initial.data,
    mode: 'onTouched',
    resolver: (values) => {
      const errors = convertToErrors(step, values);
      return Object.keys(errors).length ? { values: {}, errors } : { values, errors: {} };
    },
  });
  const data = reactHookForm.watch();
  const path = form.steps.flatMap((candidateStep, stepIndex) => (!candidateStep.show || candidateStep.show(data) ? [stepIndex] : []));

  useEffect(() => {
    saveProgress(entry.id, { data, step: current, visited: [...visited] });
  }, [entry.id, data, current, visited]);

  const arrivedStep = useRef(-1); // so that the first screen gets focus too
  useEffect(() => {
    if (arrivedStep.current === current) return;
    arrivedStep.current = current;
    const focusKey = focusOnArrival.current;
    focusOnArrival.current = undefined;
    if (focusKey) {
      void reactHookForm.trigger().then(() => reactHookForm.setFocus(focusKey));
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
      headingElement.current?.focus({ preventScroll: true });
    }
  }, [current, reactHookForm]);

  const goToStep = (stepIndex: number, focusKey?: string) => {
    setVisited(new Set([...visited, current]));
    focusOnArrival.current = focusKey;
    reactHookForm.reset(reactHookForm.getValues()); // answers stay; "touched" and "submitted" start over for the new screen
    setCurrent(stepIndex);
  };
  const goNext = () => goToStep(path.find((stepIndex) => stepIndex > current) ?? current);
  const goBack = () => {
    const previousStep = path.findLast((stepIndex) => stepIndex < current);
    if (previousStep === undefined) onExit();
    else goToStep(previousStep);
  };

  const problemCount = reactHookForm.formState.submitCount > 0 ? getStepErrors(step, data).length : 0;
  const sections = step.sections.map((section, sectionIndex) => section.fields.some((field) => isVisible(field, data)) && (
    // biome-ignore lint/suspicious/noArrayIndexKey: a step's sections are fixed, they never move or change
    <section key={sectionIndex}>
      {section.title && <h2 className="mb-5 text-2xl font-semibold">{section.title}</h2>}
      <FieldGroup className="grid grid-cols-6 gap-x-4 gap-y-7">
        {section.fields.filter((field) => isVisible(field, data)).map((field) => <Question key={field.key} field={field} data={data} />)}
      </FieldGroup>
    </section>
  ));
  return (
    <FormProvider {...reactHookForm}>
      <Steps steps={form.steps} path={path} current={current} visited={visited} data={data} onSelect={goToStep} />
      <main key={current} className="screen mx-auto max-w-2xl px-5 pt-10 sm:pt-14">
        <h1 ref={headingElement} tabIndex={-1} className="text-4xl leading-[1.1] font-bold outline-none sm:text-5xl">{step.title}</h1>
        {step.intro && <p className="mt-4 text-lg text-muted-foreground">{step.intro}</p>}
        <form noValidate className="mt-9 grid gap-12" onSubmit={reactHookForm.handleSubmit(goNext)}>
          {step.final ? <Review entry={entry} form={form} layout={layout} templateUrl={templateUrl} data={data} path={path} onFix={goToStep}>{sections}</Review> : sections}
          <div className={step.final ? undefined : 'actions'}>
            {problemCount > 0 && (
              <div role="alert" className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-destructive/8 px-4 py-3">
                <span>{problemCount === 1 ? 'Mai e un câmp de completat sau corectat.' : `Mai sunt ${problemCount} câmpuri de completat sau corectat.`}</span>
                <button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick={goNext}>Completez mai târziu</button>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <Button type="button" variant="ghost" aria-label="Înapoi" className="h-14 rounded-full text-base has-[>svg]:px-5 max-sm:w-14 max-sm:bg-secondary max-sm:has-[>svg]:px-0 sm:-ml-5" onClick={goBack}><ArrowLeft className="size-5" /><span className="max-sm:hidden">Înapoi</span></Button>
              {!step.final && <Button type="submit" className="h-14 rounded-full text-lg font-semibold has-[>svg]:px-8 max-sm:flex-1">Continuă<ArrowRight className="size-5" /></Button>}
            </div>
          </div>
        </form>
        <button
          type="button"
          className="mt-8 min-h-11 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
          onClick={() => window.confirm('Ștergeți toate datele introduse?') && onReset()}
        >
          Șterge datele introduse
        </button>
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

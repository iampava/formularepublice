import { useEffect, useRef, useState } from 'react';
import { type FieldErrors, FormProvider, useForm } from 'react-hook-form';
import { ArrowLeft, ArrowRight } from 'lucide-react';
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

const convertToErrors = (step: Step, data: Data): FieldErrors<Data> =>
  Object.fromEntries(getStepErrors(step, data).map(({ field, error }) => [field.key, { type: 'validate', message: error }]));

export function Wizard({ entry, form, layout, templateUrl, initial, onReset, onExit }: Props) {
  const [current, setCurrent] = useState(initial.step);
  const [visited, setVisited] = useState(new Set(initial.visited));
  const heading = useRef<HTMLHeadingElement>(null);
  const focusOnArrival = useRef<string>(undefined);

  const step = getStepAt(form.steps, current);
  const rhf = useForm<Data>({
    defaultValues: initial.data,
    mode: 'onTouched',
    resolver: (values) => {
      const errors = convertToErrors(step, values);
      return Object.keys(errors).length ? { values: {}, errors } : { values, errors: {} };
    },
  });
  const data = rhf.watch();
  const pathScreens = getPathScreens(form.steps, data);

  // Saved only once the visitor answers or moves, so opening the form and leaving doesn't count as having started it.
  const hasActed = useRef<boolean>(false);
  useEffect(() => {
    const answerSubscription = rhf.watch(() => { hasActed.current = true; });
    return () => answerSubscription.unsubscribe();
  }, [rhf]);
  useEffect(() => {
    if (hasActed.current) saveProgress(entry.id, { data, step: current, visited: [...visited] });
  }, [entry.id, data, current, visited]);

  const arrived = useRef(-1); // so that the first screen gets focus too
  useEffect(() => {
    if (arrived.current === current) return;
    arrived.current = current;
    const key = focusOnArrival.current;
    focusOnArrival.current = undefined;
    if (key) {
      void rhf.trigger().then(() => rhf.setFocus(key));
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
      heading.current?.focus({ preventScroll: true });
    }
  }, [current, rhf]);

  const go = (index: number, focusKey?: string) => {
    hasActed.current = true;
    setVisited(new Set([...visited, current]));
    focusOnArrival.current = focusKey;
    rhf.reset(rhf.getValues()); // answers stay; "touched" and "submitted" start over for the new screen
    setCurrent(index);
  };
  const goNext = () => go(pathScreens.find(({ stepIndex }) => stepIndex > current)?.stepIndex ?? current);
  const goBack = () => {
    const previous = pathScreens.findLast(({ stepIndex }) => stepIndex < current)?.stepIndex;
    if (previous == null) onExit();
    else go(previous);
  };

  const problems = rhf.formState.submitCount > 0 ? getStepErrors(step, data).length : 0;
  const sections = step.sections.map((section, i) => section.fields.some((f) => isVisible(f, data)) && (
    // biome-ignore lint/suspicious/noArrayIndexKey: a step's sections are fixed, they never move or change
    <section key={i}>
      {section.title && <h2 className="mb-5 text-2xl font-semibold">{section.title}</h2>}
      <FieldGroup className="grid grid-cols-6 gap-x-4 gap-y-7">
        {section.fields.filter((f) => isVisible(f, data)).map((f) => <Question key={f.key} field={f} data={data} />)}
      </FieldGroup>
    </section>
  ));
  return (
    <FormProvider {...rhf}>
      <Steps pathScreens={pathScreens} currentStepIndex={current} activeGroup={step.group} visited={visited} data={data} onSelect={go} />
      <main key={current} className="screen page-container pt-10 sm:pt-14">
        <div className="max-w-2xl">
          <h1 ref={heading} tabIndex={-1} className="text-4xl leading-[1.1] font-bold outline-none sm:text-5xl">{step.title}</h1>
          {step.intro && <p className="mt-4 text-lg text-muted-foreground">{step.intro}</p>}
          <form noValidate className="mt-9 grid gap-12" onSubmit={rhf.handleSubmit(goNext)}>
            {step.final ? <Review entry={entry} form={form} layout={layout} templateUrl={templateUrl} data={data} pathScreens={pathScreens} onFix={go}>{sections}</Review> : sections}
            <div className={step.final ? undefined : 'actions'}>
              {problems > 0 && (
                <div role="alert" className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-destructive/8 px-4 py-3">
                  <span>{problems === 1 ? 'Mai e un câmp de completat sau corectat.' : `Mai sunt ${problems} câmpuri de completat sau corectat.`}</span>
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
        </div>
      </main>
    </FormProvider>
  );
}

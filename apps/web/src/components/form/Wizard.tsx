import { useEffect, useRef, useState } from 'react';
import { type FieldErrors, FormProvider, useForm } from 'react-hook-form';
import { ArrowLeft, ArrowRight, Check, Lock } from 'lucide-react';
import { isVisible, stepErrors } from '@formulare/engine/model';
import type { Data, Form, Layout, Step } from '@formulare/engine/types';
import type { Entry } from '@formulare/forms';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { type Progress, saveProgress } from '@/lib/storage';
import { Question } from './Question';
import { Review } from './Review';
import { Steps } from './Steps';

interface Props {
  entry: Entry;
  form: Form;
  layout: Layout;
  templateUrl: string;
  initial: Progress;
  onReset: () => void;
}

const toErrors = (step: Step, data: Data): FieldErrors<Data> =>
  Object.fromEntries(stepErrors(step, data).map(({ field, error }) => [field.key, { type: 'validate', message: error }]));

export function Wizard({ entry, form, layout, templateUrl, initial, onReset }: Props) {
  const [current, setCurrent] = useState(initial.step);
  const [visited, setVisited] = useState(new Set(initial.visited));
  const heading = useRef<HTMLHeadingElement>(null);
  const focusOnArrival = useRef<string>(undefined);

  const step = form.steps[current] as Step | undefined;
  const rhf = useForm<Data>({
    defaultValues: initial.data,
    mode: 'onTouched',
    resolver: (values) => {
      const errors = step ? toErrors(step, values) : {};
      return Object.keys(errors).length ? { values: {}, errors } : { values, errors: {} };
    },
  });
  const data = rhf.watch();
  const path = form.steps.flatMap((s, i) => (!s.show || s.show(data) ? [i] : []));

  useEffect(() => {
    saveProgress(entry.id, { data, step: current, visited: [...visited] });
  }, [entry.id, data, current, visited]);

  const arrived = useRef(current);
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
    if (current >= 0) setVisited(new Set([...visited, current]));
    focusOnArrival.current = focusKey;
    rhf.reset(rhf.getValues()); // answers stay; "touched" and "submitted" start over for the new screen
    setCurrent(index);
  };
  const goNext = () => go(path.find((i) => i > current) ?? current);
  const goBack = () => go(path.findLast((i) => i < current) ?? -1);

  if (!step) return <Start entry={entry} form={form} onStart={() => go(0)} headingRef={heading} />;

  const problems = rhf.formState.submitCount > 0 ? stepErrors(step, data).length : 0;
  const sections = step.sections.map((section, i) => section.fields.some((f) => isVisible(f, data)) && (
    <section key={i}>
      {section.title && <h2 className="mb-5 text-2xl font-semibold">{section.title}</h2>}
      <FieldGroup className="grid grid-cols-6 gap-x-4 gap-y-7">
        {section.fields.filter((f) => isVisible(f, data)).map((f) => <Question key={f.key} field={f} data={data} />)}
      </FieldGroup>
    </section>
  ));
  return (
    <FormProvider {...rhf}>
      <Steps steps={form.steps} path={path} current={current} visited={visited} data={data} onSelect={go} />
      <main key={current} className="screen mx-auto max-w-2xl px-5 pt-10 sm:pt-14">
        <h1 ref={heading} tabIndex={-1} className="text-4xl leading-[1.1] font-bold outline-none sm:text-5xl">{step.title}</h1>
        {step.intro && <p className="mt-4 text-lg text-muted-foreground">{step.intro}</p>}
        <form noValidate className="mt-9 grid gap-12" onSubmit={rhf.handleSubmit(goNext)}>
          {step.final ? <Review entry={entry} form={form} layout={layout} templateUrl={templateUrl} data={data} path={path} onFix={go}>{sections}</Review> : sections}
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
      </main>
    </FormProvider>
  );
}

function Start({ entry, form, onStart, headingRef }: { entry: Entry; form: Form; onStart: () => void; headingRef: React.Ref<HTMLHeadingElement> }) {
  return (
    <main className="screen mx-auto grid max-w-5xl items-center gap-14 px-5 pt-12 sm:pt-16 lg:grid-cols-[1.35fr_1fr]">
      <div>
        <p className="font-semibold text-primary">{entry.institution}</p>
        <h1 ref={headingRef} tabIndex={-1} className="mt-2 text-4xl leading-[1.08] font-bold outline-none sm:text-5xl">{entry.title}</h1>
        <p className="mt-5 text-lg text-muted-foreground">Răspundeți la câteva întrebări, pe rând. La final primiți formularul oficial completat, gata de tipărit și semnat.</p>
        <h2 className="mt-9 text-xl font-semibold">Să aveți la îndemână</h2>
        <ul className="mt-4 grid gap-3">
          {form.prepare.map((item) => <li key={item} className="flex gap-3"><Check className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />{item}</li>)}
        </ul>
        <Button className="mt-10 h-16 rounded-full text-xl has-[>svg]:px-10 font-semibold" onClick={onStart}>Începe<ArrowRight className="size-6" /></Button>
        <p className="mt-5 flex gap-2 text-sm text-muted-foreground"><Lock className="mt-0.5 size-4 shrink-0" aria-hidden />Datele rămân pe dispozitivul dvs. și dispar când închideți pagina.</p>
      </div>
      {entry.preview && (
        <div className="relative hidden h-[30rem] overflow-hidden rounded-3xl bg-secondary lg:block" aria-hidden>
          <img src={entry.preview} alt="" className="paper absolute top-12 left-10 w-[24rem] max-w-none rotate-2 rounded-sm" />
        </div>
      )}
    </main>
  );
}

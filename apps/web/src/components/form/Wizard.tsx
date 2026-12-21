import { useEffect, useRef, useState } from 'react';
import { type FieldErrors, FormProvider, useForm } from 'react-hook-form';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { isVisible, stepErrors } from '@formulare/engine/model';
import type { Data, Form, Layout, Step } from '@formulare/engine/types';
import type { Entry } from '@formulare/forms';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldGroup } from '@/components/ui/field';
import { type Progress, saveProgress } from '@/lib/storage';
import { Question } from './Question';
import { Review } from './Review';
import { StepList } from './StepList';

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
  return (
    <FormProvider {...rhf}>
      <div className="grid gap-6 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-12">
        <StepList steps={form.steps} path={path} current={current} visited={visited} data={data} onSelect={go} />
        <main className="min-w-0">
          <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold outline-none">{step.title}</h1>
          {step.intro && <p className="mt-2 max-w-prose text-muted-foreground">{step.intro}</p>}
          <form noValidate className="mt-6 grid gap-4" onSubmit={rhf.handleSubmit(goNext)}>
            {step.final && <Review form={form} data={data} path={path} onFix={go} />}
            {step.sections.map((section, i) => section.fields.some((f) => isVisible(f, data)) && (
              <Card key={i} className="gap-5 shadow-none">
                {section.title && <CardHeader><CardTitle className="font-heading text-lg"><h2>{section.title}</h2></CardTitle></CardHeader>}
                <CardContent>
                  <FieldGroup className="grid grid-cols-6 gap-x-4 gap-y-6">
                    {section.fields.filter((f) => isVisible(f, data)).map((f) => <Question key={f.key} field={f} data={data} />)}
                  </FieldGroup>
                </CardContent>
              </Card>
            ))}
            {step.final && <Review.Download entry={entry} form={form} layout={layout} templateUrl={templateUrl} data={data} />}
            {problems > 0 && (
              <div role="alert" className="flex flex-wrap gap-x-4 gap-y-1 rounded-lg border border-destructive bg-card px-4 py-3">
                <span>{problems === 1 ? 'Mai e un câmp de completat sau corectat.' : `Mai sunt ${problems} câmpuri de completat sau corectat.`}</span>
                <button type="button" className="text-primary underline underline-offset-4" onClick={goNext}>Completez mai târziu</button>
              </div>
            )}
            <div className="mt-2 flex gap-3">
              <Button type="button" variant="outline" size="lg" className="h-12 text-base" onClick={goBack}><ArrowLeft />Înapoi</Button>
              {!step.final && <Button type="submit" size="lg" className="h-12 flex-1 text-base sm:flex-none">Continuă<ArrowRight /></Button>}
            </div>
          </form>
          <button
            type="button"
            className="mt-10 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
            onClick={() => window.confirm('Ștergeți toate datele introduse?') && onReset()}
          >
            Șterge datele introduse
          </button>
        </main>
      </div>
    </FormProvider>
  );
}

function Start({ entry, form, onStart, headingRef }: { entry: Entry; form: Form; onStart: () => void; headingRef: React.Ref<HTMLHeadingElement> }) {
  return (
    <main className="mx-auto max-w-xl">
      <p className="text-sm font-medium text-muted-foreground">{entry.institution}</p>
      <h1 ref={headingRef} tabIndex={-1} className="mt-1 text-4xl font-bold outline-none">{entry.title}</h1>
      <p className="mt-3 text-lg text-muted-foreground">
        Răspundeți la câteva întrebări, pe rând. La final primiți formularul oficial completat, gata de tipărit și semnat.
      </p>
      <Card className="my-8 gap-3 shadow-none">
        <CardHeader><CardTitle className="font-heading text-lg"><h2>Să aveți la îndemână</h2></CardTitle></CardHeader>
        <CardContent><ul className="list-disc space-y-1 pl-5">{form.prepare.map((item) => <li key={item}>{item}</li>)}</ul></CardContent>
      </Card>
      <Button size="lg" className="h-13 px-8 text-lg" onClick={onStart}>Începe<ArrowRight /></Button>
      <p className="mt-5 text-sm text-muted-foreground">Datele rămân pe dispozitivul dvs. Nu le trimitem nicăieri și dispar când închideți pagina.</p>
    </main>
  );
}

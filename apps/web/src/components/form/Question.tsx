import { Controller, type ControllerRenderProps, useFormContext } from 'react-hook-form';
import { CalendarCheck, Check, Info } from 'lucide-react';
import { useState } from 'react';
import { applyAnswer, isRequired, getOptionsFor } from '@formulare/engine/model';
import type { AnswerType, Data, Field as FieldDefinition, Option, Value } from '@formulare/engine/types';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from '@/components/ui/native-select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { showDate, typeDate } from '@/lib/dates';
import { cn } from '@/lib/utils';

const widths = { 1: 'col-span-2 sm:col-span-1', 2: 'col-span-2', 3: 'col-span-6 sm:col-span-3', 4: 'col-span-4', 6: 'col-span-6' };
const controlClass = 'h-14 rounded-xl bg-muted px-4 text-lg shadow-none transition-colors hover:bg-secondary focus-visible:bg-background md:text-lg';

interface ControlProps {
  field: FieldDefinition;
  data: Data;
  id: string;
  input: ControllerRenderProps<Data>;
  onAnswer: (value: Value) => void;
  invalid: boolean;
  describedBy: string;
}

/** One entry of a form definition: a question, or something shown between questions. */
export function Question({ field, data }: { field: FieldDefinition; data: Data }) {
  const { control, getValues, setValue } = useFormContext<Data>();

  switch (field.type) {
    case 'heading': return <h3 className="col-span-6 mt-2 -mb-2 text-xl font-semibold">{field.label}</h3>;
    case 'note': return <p className="col-span-6 flex gap-3 rounded-2xl bg-secondary px-4 py-3.5"><Info className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />{field.text?.(data) ?? field.label}</p>;
    // A quick button without answers to fill in has nothing to do. The forms' tests make sure there is none.
    case 'quick': return field.set == null ? null : <Quick label={field.label} getAnswers={field.set} data={data} />;
    // Questions the user answers, rendered below.
    case undefined:
    case 'text':
    case 'date':
    case 'select':
    case 'choice':
    case 'multi':
    case 'check': break;
    default: {
      const unhandledType = field.type satisfies never;
      console.error({ type: unhandledType }, 'Forgot to render a field type');
      return null;
    }
  }

  const answerType: AnswerType = field.type ?? 'text';
  const id = `f-${field.key}`;
  const describedBy = `${id}-info`;
  return (
    <Controller
      control={control}
      name={field.key}
      render={({ field: input, fieldState }) => {
        const props: ControlProps = {
          field, data, id, input, describedBy, invalid: fieldState.invalid,
          onAnswer: (value) => {
            // One answer can suggest others (bank from IBAN), so apply whatever it changed.
            const before = getValues();
            const after = applyAnswer(field, value, before);
            for (const [key, suggestedAnswer] of Object.entries(after)) if (key !== field.key && suggestedAnswer !== before[key]) setValue(key, suggestedAnswer);
            input.onChange(value);
          },
        };
        const error = fieldState.error && <FieldError id={describedBy}>{fieldState.error.message}</FieldError>;
        const hint = field.hint && <FieldDescription>{field.hint}</FieldDescription>;

        const answerControl = renderAnswerControl(answerType, props);

        switch (answerType) {
          case 'check': return answerControl;
          case 'choice':
          case 'multi':
            return (
              <FieldSet className={cn(widths[field.w ?? 6], 'gap-0')} id={id} data-invalid={fieldState.invalid}>
                <FieldLegend className="mb-3 text-lg font-semibold">{field.label}</FieldLegend>
                {hint && <div className="mb-2">{hint}</div>}
                {answerControl}
                {error && <div className="mt-1.5">{error}</div>}
              </FieldSet>
            );
          case 'text':
          case 'date':
          case 'select':
            return (
              <Field className={cn(widths[field.w ?? 6], 'gap-2')} data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={id} className="flex-wrap gap-x-1.5 gap-y-0 text-base font-semibold text-foreground">
                  {field.label}{!isRequired(field, data) && <span className="font-normal text-muted-foreground">(opțional)</span>}
                </FieldLabel>
                {answerControl}
                {hint}
                {error}
              </Field>
            );
          default: {
            const unhandledType = answerType satisfies never;
            console.error({ type: unhandledType }, 'Forgot to lay out an answer type');
            return answerControl;
          }
        }
      }}
    />
  );
}

/**
 * Picks the input the user answers a question with.
 */
function renderAnswerControl(
  /** What kind of answer the question takes. */
  answerType: AnswerType,
  /** What the input needs to show and change the answer. */
  controlProps: ControlProps,
) {
  switch (answerType) {
    case 'text': return <TextInput {...controlProps} />;
    case 'date': return <DateInput {...controlProps} />;
    case 'select': return <Select {...controlProps} />;
    case 'choice': return <Choice {...controlProps} />;
    case 'multi': return <Multi {...controlProps} />;
    case 'check': return <SingleCheck {...controlProps} />;
    default: {
      const unhandledType = answerType satisfies never;
      console.error({ type: unhandledType }, 'Forgot to render an answer type');
      return <TextInput {...controlProps} />;
    }
  }
}

function TextInput({ field, id, input, onAnswer, invalid, describedBy }: ControlProps) {
  return (
    <>
      <Input
        id={id}
        ref={input.ref}
        name={input.name}
        value={readText(input.value)}
        onChange={(e) => onAnswer(e.target.value)}
        onBlur={input.onBlur}
        type={field.check === 'email' ? 'email' : field.tel ? 'tel' : 'text'}
        inputMode={field.numeric ? 'numeric' : undefined}
        autoComplete={field.auto ?? 'off'}
        list={field.suggest && `${id}-list`}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className={controlClass}
      />
      {field.suggest && <datalist id={`${id}-list`}>{field.suggest.map((s) => <option key={s} value={s} />)}</datalist>}
    </>
  );
}

function DateInput({ id, input, onAnswer, invalid, describedBy }: ControlProps) {
  const [draft, setDraft] = useState<string | null>(null); // what is being typed; null when not focused
  return (
    <Input
      id={id}
      ref={input.ref}
      name={input.name}
      value={draft ?? showDate(readText(input.value))}
      inputMode="numeric"
      autoComplete="off"
      placeholder="zz.ll.aaaa"
      onChange={(e) => {
        const atEnd = e.target.selectionStart === e.target.value.length;
        const { shown, value } = typeDate(e.target.value);
        setDraft(atEnd ? shown : e.target.value);
        onAnswer(value);
      }}
      onBlur={() => { setDraft(null); input.onBlur(); }}
      aria-invalid={invalid}
      aria-describedby={describedBy}
      className={controlClass}
    />
  );
}

function Select({ field, data, id, input, onAnswer, invalid, describedBy }: ControlProps) {
  const renderOption = (o: Option) => <NativeSelectOption key={o.value} value={o.value}>{o.label}</NativeSelectOption>;
  return (
    <div className="[&>div]:w-full">
      <NativeSelect
        id={id}
        ref={input.ref}
        name={input.name}
        value={readText(input.value)}
        onChange={(e) => onAnswer(e.target.value)}
        onBlur={input.onBlur}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className={controlClass}
      >
        <NativeSelectOption value="">Alegeți…</NativeSelectOption>
        {field.options
          ? getOptionsFor(field, data).map(renderOption)
          : field.groups?.map(([label, options]) => <NativeSelectOptGroup key={label} label={label}>{options.map(renderOption)}</NativeSelectOptGroup>)}
      </NativeSelect>
    </div>
  );
}

function OptionCard({ id, option, children }: { id: string; option: Option; children: React.ReactNode }) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-start gap-3 rounded-2xl bg-muted px-4 py-4 text-lg leading-6 ring-1 ring-transparent transition ring-inset hover:bg-secondary has-focus-visible:ring-2 has-focus-visible:ring-ring has-data-[state=checked]:bg-secondary has-data-[state=checked]:ring-2 has-data-[state=checked]:ring-primary"
    >
      {children}
      <span>{option.label}{option.hint && <span className="mt-1 block text-sm leading-snug text-muted-foreground">{option.hint}</span>}</span>
    </label>
  );
}

/** Short answers sit side by side; longer ones get a column each. */
const getOptionGridClass = (options: Option[]) => (options.every((o) => o.label.length < 12 && !o.hint)
  ? 'flex flex-wrap gap-3 [&>label]:min-w-28' : 'grid gap-3 sm:grid-cols-2');

function Choice({ field, data, id, input, onAnswer, invalid, describedBy }: ControlProps) {
  const options = getOptionsFor(field, data);
  return (
    <RadioGroup value={readText(input.value)} onValueChange={onAnswer} onBlur={input.onBlur} aria-invalid={invalid} aria-describedby={describedBy} className={getOptionGridClass(options)}>
      {options.map((o, i) => (
        <OptionCard key={o.value} id={`${id}-${o.value}`} option={o}>
          <RadioGroupItem id={`${id}-${o.value}`} value={o.value} ref={i === 0 ? input.ref : undefined} aria-invalid={invalid} className="mt-0.5 size-5 bg-background shadow-none" />
        </OptionCard>
      ))}
    </RadioGroup>
  );
}

function Multi({ field, data, id, input, onAnswer, invalid, describedBy }: ControlProps) {
  const options = getOptionsFor(field, data);
  const chosen = Array.isArray(input.value) ? input.value : [];
  const exclusive = options.filter((o) => o.exclusive).map((o) => o.value);
  const toggle = (option: Option, on: boolean) => {
    const rest = chosen.filter((v) => v !== option.value && !option.exclusive && !exclusive.includes(v));
    onAnswer(on ? [...rest, option.value] : rest);
  };
  return (
    <div data-slot="checkbox-group" className={getOptionGridClass(options)}>
      {options.map((o, i) => (
        <OptionCard key={o.value} id={`${id}-${o.value}`} option={o}>
          <Checkbox
            id={`${id}-${o.value}`}
            value={o.value}
            ref={i === 0 ? input.ref : undefined}
            checked={chosen.includes(o.value)}
            onCheckedChange={(on) => toggle(o, on === true)}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            className="mt-0.5 size-5 bg-background shadow-none"
          />
        </OptionCard>
      ))}
    </div>
  );
}

function SingleCheck({ field, id, input, onAnswer }: ControlProps) {
  return (
    <Field orientation="horizontal" className="col-span-6">
      <Checkbox id={id} ref={input.ref} checked={Boolean(input.value)} onCheckedChange={(on) => onAnswer(on === true)} className="mt-0.5 size-5 shadow-none" />
      <FieldContent className="gap-0.5">
        <FieldLabel htmlFor={id} className="cursor-pointer text-lg leading-6 font-normal">{field.label}</FieldLabel>
        {field.hint && <FieldDescription>{field.hint}</FieldDescription>}
      </FieldContent>
    </Field>
  );
}

/** One tap that fills in several answers. */
function Quick({ label, getAnswers, data }: { label: string; getAnswers: (data: Data) => Record<string, string>; data: Data }) {
  const { setValue } = useFormContext<Data>();
  const values = getAnswers(data);
  const chosen = Object.entries(values).every(([key, value]) => data[key] === value);
  return (
    <div className="col-span-6">
      <Button
        type="button"
        variant={chosen ? 'default' : 'secondary'}
        aria-pressed={chosen}
        className="h-auto min-h-14 rounded-full py-3 text-base has-[>svg]:px-6 font-semibold whitespace-normal"
        onClick={() => {
          for (const [key, value] of Object.entries(values)) setValue(key, value, { shouldValidate: true });
        }}
      >
        {chosen ? <Check className="size-5" /> : <CalendarCheck className="size-5" />}{label}
      </Button>
    </div>
  );
}

/** The text a text-like control shows for an answer: empty when there is none or when it is not text. */
function readText(
  /** The answer held by the control. */
  controlAnswer: Value,
): string {
  return typeof controlAnswer === 'string' ? controlAnswer : '';
}

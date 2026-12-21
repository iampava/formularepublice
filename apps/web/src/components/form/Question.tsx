import { Controller, type ControllerRenderProps, useFormContext } from 'react-hook-form';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { answer, optionsFor } from '@formulare/engine/model';
import type { Data, Field as FieldDefinition, Option, Value } from '@formulare/engine/types';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet, FieldTitle } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from '@/components/ui/native-select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { showDate, typeDate } from '@/lib/dates';
import { cn } from '@/lib/utils';

const widths = { 1: 'col-span-2 sm:col-span-1', 2: 'col-span-2', 3: 'col-span-6 sm:col-span-3', 4: 'col-span-4', 6: 'col-span-6' };
const controlClass = 'h-12 bg-card text-base md:text-base';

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

  if (field.type === 'heading') return <h3 className="col-span-6 -mb-2 font-semibold">{field.label}</h3>;
  if (field.type === 'note') return <p className="col-span-6 rounded-lg bg-secondary px-4 py-3">{field.text?.(data) ?? field.label}</p>;
  if (field.type === 'quick') return <Quick field={field} data={data} />;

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
            const after = answer(field, value, before);
            for (const key of Object.keys(after)) if (key !== field.key && after[key] !== before[key]) setValue(key, after[key]);
            input.onChange(value);
          },
        };
        const error = fieldState.error && <FieldError id={describedBy}>{fieldState.error.message}</FieldError>;
        const hint = field.hint && <FieldDescription>{field.hint}</FieldDescription>;

        if (field.type === 'check') return <SingleCheck {...props} />;
        if (field.type === 'choice' || field.type === 'multi') {
          return (
            <FieldSet className={cn(widths[field.w ?? 6], 'gap-0')} id={id} data-invalid={fieldState.invalid}>
              <FieldLegend className="mb-2 text-base">{field.label}</FieldLegend>
              {hint && <div className="mb-2">{hint}</div>}
              {field.type === 'choice' ? <Choice {...props} /> : <Multi {...props} />}
              {error && <div className="mt-1.5">{error}</div>}
            </FieldSet>
          );
        }
        return (
          <Field className={cn(widths[field.w ?? 6], 'gap-1.5')} data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor={id} className="text-base text-foreground">
              {field.label}{!field.req && <span className="font-normal text-muted-foreground">(opțional)</span>}
            </FieldLabel>
            {field.type === 'select' ? <Select {...props} /> : field.type === 'date' ? <DateInput {...props} /> : <TextInput {...props} />}
            {hint}
            {error}
          </Field>
        );
      }}
    />
  );
}

function TextInput({ field, id, input, onAnswer, invalid, describedBy }: ControlProps) {
  return (
    <>
      <Input
        id={id}
        ref={input.ref}
        name={input.name}
        value={input.value ?? ''}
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
  const [draft, setDraft] = useState<string>(); // what is being typed; undefined when not focused
  return (
    <Input
      id={id}
      ref={input.ref}
      name={input.name}
      value={draft ?? showDate(input.value)}
      inputMode="numeric"
      autoComplete="off"
      placeholder="zz.ll.aaaa"
      onChange={(e) => {
        const atEnd = e.target.selectionStart === e.target.value.length;
        const { shown, value } = typeDate(e.target.value);
        setDraft(atEnd ? shown : e.target.value);
        onAnswer(value);
      }}
      onBlur={() => { setDraft(undefined); input.onBlur(); }}
      aria-invalid={invalid}
      aria-describedby={describedBy}
      className={controlClass}
    />
  );
}

function Select({ field, data, id, input, onAnswer, invalid, describedBy }: ControlProps) {
  const toOption = (o: Option) => <NativeSelectOption key={o.value} value={o.value}>{o.label}</NativeSelectOption>;
  return (
    <div className="[&>div]:w-full">
      <NativeSelect
        id={id}
        ref={input.ref}
        name={input.name}
        value={input.value ?? ''}
        onChange={(e) => onAnswer(e.target.value)}
        onBlur={input.onBlur}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className={controlClass}
      >
        <NativeSelectOption value="">Alegeți…</NativeSelectOption>
        {field.options
          ? optionsFor(field, data).map(toOption)
          : field.groups?.map(([label, options]) => <NativeSelectOptGroup key={label} label={label}>{options.map(toOption)}</NativeSelectOptGroup>)}
      </NativeSelect>
    </div>
  );
}

function OptionCard({ id, option, children }: { id: string; option: Option; children: React.ReactNode }) {
  return (
    <FieldLabel htmlFor={id} className="cursor-pointer bg-card has-[>[data-slot=field]]:rounded-lg has-data-[state=checked]:bg-secondary [&>*]:data-[slot=field]:px-4 [&>*]:data-[slot=field]:py-3">
      <Field orientation="horizontal">
        {children}
        <FieldContent className="gap-0.5">
          <FieldTitle className="text-base font-normal text-foreground">{option.label}</FieldTitle>
          {option.hint && <FieldDescription>{option.hint}</FieldDescription>}
        </FieldContent>
      </Field>
    </FieldLabel>
  );
}

/** Short answers sit side by side; longer ones get a column each. */
const optionGrid = (options: Option[]) => (options.every((o) => o.label.length < 12 && !o.hint)
  ? 'flex flex-wrap gap-2 [&>label]:w-auto! [&>label]:min-w-24' : 'grid gap-2 sm:grid-cols-2');

function Choice({ field, data, id, input, onAnswer, invalid, describedBy }: ControlProps) {
  const options = optionsFor(field, data);
  return (
    <RadioGroup value={input.value ?? ''} onValueChange={onAnswer} onBlur={input.onBlur} aria-invalid={invalid} aria-describedby={describedBy} className={optionGrid(options)}>
      {options.map((o, i) => (
        <OptionCard key={o.value} id={`${id}-${o.value}`} option={o}>
          <RadioGroupItem id={`${id}-${o.value}`} value={o.value} ref={i === 0 ? input.ref : undefined} aria-invalid={invalid} className="size-5" />
        </OptionCard>
      ))}
    </RadioGroup>
  );
}

function Multi({ field, data, id, input, onAnswer, invalid, describedBy }: ControlProps) {
  const options = optionsFor(field, data);
  const chosen: string[] = input.value ?? [];
  const exclusive = options.filter((o) => o.exclusive).map((o) => o.value);
  const toggle = (option: Option, on: boolean) => {
    const rest = chosen.filter((v) => v !== option.value && !option.exclusive && !exclusive.includes(v));
    onAnswer(on ? [...rest, option.value] : rest);
  };
  return (
    <div data-slot="checkbox-group" className={optionGrid(options)}>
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
            className="size-5"
          />
        </OptionCard>
      ))}
    </div>
  );
}

function SingleCheck({ field, id, input, onAnswer }: ControlProps) {
  return (
    <Field orientation="horizontal" className="col-span-6">
      <Checkbox id={id} ref={input.ref} checked={Boolean(input.value)} onCheckedChange={(on) => onAnswer(on === true)} className="size-5" />
      <FieldContent className="gap-0.5">
        <FieldLabel htmlFor={id} className="cursor-pointer text-base font-normal">{field.label}</FieldLabel>
        {field.hint && <FieldDescription>{field.hint}</FieldDescription>}
      </FieldContent>
    </Field>
  );
}

/** One tap that fills in several answers. */
function Quick({ field, data }: { field: FieldDefinition; data: Data }) {
  const { setValue } = useFormContext<Data>();
  const values = field.set!(data);
  const chosen = Object.entries(values).every(([key, value]) => data[key] === value);
  return (
    <div className="col-span-6">
      <Button
        type="button"
        variant={chosen ? 'default' : 'outline'}
        aria-pressed={chosen}
        className="h-auto min-h-12 rounded-full border-primary px-5 py-2 text-base whitespace-normal"
        onClick={() => Object.entries(values).forEach(([key, value]) => setValue(key, value, { shouldValidate: true }))}
      >
        {chosen && <Check />}{field.label}
      </Button>
    </div>
  );
}

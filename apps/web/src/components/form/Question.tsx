import { Controller, type ControllerRenderProps, useFormContext } from 'react-hook-form';
import { CalendarCheck, Check, Info } from 'lucide-react';
import { useState } from 'react';
import { applyAnswer, isRequired, getOptionsFor } from '@formulare/engine/model';
import type { Data, Field as FieldDefinition, Option, Value } from '@formulare/engine/types';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from '@/components/ui/native-select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { showDate, typeDate } from '@/lib/dates';
import { cn } from '@/lib/utils';

const widthClasses = { 1: 'col-span-2 sm:col-span-1', 2: 'col-span-2', 3: 'col-span-6 sm:col-span-3', 4: 'col-span-4', 6: 'col-span-6' };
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

  if (field.type === 'heading') return <h3 className="col-span-6 mt-2 -mb-2 text-xl font-semibold">{field.label}</h3>;
  if (field.type === 'note') return <p className="col-span-6 flex gap-3 rounded-2xl bg-secondary px-4 py-3.5"><Info className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />{field.text?.(data) ?? field.label}</p>;
  if (field.type === 'quick') return <Quick field={field} data={data} />;

  const inputId = `f-${field.key}`;
  const describedBy = `${inputId}-info`;
  return (
    <Controller
      control={control}
      name={field.key}
      render={({ field: input, fieldState }) => {
        const controlProps: ControlProps = {
          field, data, id: inputId, input, describedBy, invalid: fieldState.invalid,
          onAnswer: (value) => {
            // One answer can suggest others (bank from IBAN), so apply whatever it changed.
            const answersBefore = getValues();
            const answersAfter = applyAnswer(field, value, answersBefore);
            for (const key of Object.keys(answersAfter)) if (key !== field.key && answersAfter[key] !== answersBefore[key]) setValue(key, answersAfter[key]);
            input.onChange(value);
          },
        };
        const errorElement = fieldState.error && <FieldError id={describedBy}>{fieldState.error.message}</FieldError>;
        const hintElement = field.hint && <FieldDescription>{field.hint}</FieldDescription>;

        if (field.type === 'check') return <SingleCheck {...controlProps} />;
        if (field.type === 'choice' || field.type === 'multi') {
          return (
            <FieldSet className={cn(widthClasses[field.w ?? 6], 'gap-0')} id={inputId} data-invalid={fieldState.invalid}>
              <FieldLegend className="mb-3 text-lg font-semibold">{field.label}</FieldLegend>
              {hintElement && <div className="mb-2">{hintElement}</div>}
              {field.type === 'choice' ? <Choice {...controlProps} /> : <Multi {...controlProps} />}
              {errorElement && <div className="mt-1.5">{errorElement}</div>}
            </FieldSet>
          );
        }
        return (
          <Field className={cn(widthClasses[field.w ?? 6], 'gap-2')} data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor={inputId} className="flex-wrap gap-x-1.5 gap-y-0 text-base font-semibold text-foreground">
              {field.label}{!isRequired(field, data) && <span className="font-normal text-muted-foreground">(opțional)</span>}
            </FieldLabel>
            {field.type === 'select' ? <Select {...controlProps} /> : field.type === 'date' ? <DateInput {...controlProps} /> : <TextInput {...controlProps} />}
            {hintElement}
            {errorElement}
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
        onChange={(event) => onAnswer(event.target.value)}
        onBlur={input.onBlur}
        type={field.check === 'email' ? 'email' : field.tel ? 'tel' : 'text'}
        inputMode={field.numeric ? 'numeric' : undefined}
        autoComplete={field.auto ?? 'off'}
        list={field.suggest && `${id}-list`}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className={controlClass}
      />
      {field.suggest && <datalist id={`${id}-list`}>{field.suggest.map((suggestion) => <option key={suggestion} value={suggestion} />)}</datalist>}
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
      value={draft ?? showDate(input.value)}
      inputMode="numeric"
      autoComplete="off"
      placeholder="zz.ll.aaaa"
      onChange={(event) => {
        const atEnd = event.target.selectionStart === event.target.value.length;
        const { shown, value } = typeDate(event.target.value);
        setDraft(atEnd ? shown : event.target.value);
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
  const renderOption = (option: Option) => <NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>;
  return (
    <div className="[&>div]:w-full">
      <NativeSelect
        id={id}
        ref={input.ref}
        name={input.name}
        value={input.value ?? ''}
        onChange={(event) => onAnswer(event.target.value)}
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

function Choice({ field, data, id, input, onAnswer, invalid, describedBy }: ControlProps) {
  const options = getOptionsFor(field, data);
  return (
    <RadioGroup value={input.value ?? ''} onValueChange={onAnswer} onBlur={input.onBlur} aria-invalid={invalid} aria-describedby={describedBy} className={getOptionGridClass(options)}>
      {options.map((option, optionIndex) => (
        <OptionCard key={option.value} id={`${id}-${option.value}`} option={option}>
          <RadioGroupItem id={`${id}-${option.value}`} value={option.value} ref={optionIndex === 0 ? input.ref : undefined} aria-invalid={invalid} className="mt-0.5 size-5 bg-background shadow-none" />
        </OptionCard>
      ))}
    </RadioGroup>
  );
}

function Multi({ field, data, id, input, onAnswer, invalid, describedBy }: ControlProps) {
  const options = getOptionsFor(field, data);
  const chosen: string[] = input.value ?? [];
  const exclusiveValues = options.filter((option) => option.exclusive).map((option) => option.value);
  const toggleOption = (option: Option, isTicked: boolean) => {
    const otherValues = chosen.filter((chosenValue) => chosenValue !== option.value && !option.exclusive && !exclusiveValues.includes(chosenValue));
    onAnswer(isTicked ? [...otherValues, option.value] : otherValues);
  };
  return (
    <div data-slot="checkbox-group" className={getOptionGridClass(options)}>
      {options.map((option, optionIndex) => (
        <OptionCard key={option.value} id={`${id}-${option.value}`} option={option}>
          <Checkbox
            id={`${id}-${option.value}`}
            value={option.value}
            ref={optionIndex === 0 ? input.ref : undefined}
            checked={chosen.includes(option.value)}
            onCheckedChange={(checkedState) => toggleOption(option, checkedState === true)}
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
      <Checkbox id={id} ref={input.ref} checked={Boolean(input.value)} onCheckedChange={(checkedState) => onAnswer(checkedState === true)} className="mt-0.5 size-5 shadow-none" />
      <FieldContent className="gap-0.5">
        <FieldLabel htmlFor={id} className="cursor-pointer text-lg leading-6 font-normal">{field.label}</FieldLabel>
        {field.hint && <FieldDescription>{field.hint}</FieldDescription>}
      </FieldContent>
    </Field>
  );
}

/** One tap that fills in several answers. */
function Quick({ field, data }: { field: FieldDefinition; data: Data }) {
  const { setValue } = useFormContext<Data>();
  const quickAnswers = field.set!(data);
  const chosen = Object.entries(quickAnswers).every(([key, value]) => data[key] === value);
  return (
    <div className="col-span-6">
      <Button
        type="button"
        variant={chosen ? 'default' : 'secondary'}
        aria-pressed={chosen}
        className="h-auto min-h-14 rounded-full py-3 text-base has-[>svg]:px-6 font-semibold whitespace-normal"
        onClick={() => {
          for (const [key, value] of Object.entries(quickAnswers)) setValue(key, value, { shouldValidate: true });
        }}
      >
        {chosen ? <Check className="size-5" /> : <CalendarCheck className="size-5" />}{field.label}
      </Button>
    </div>
  );
}

/** Short answers sit side by side; longer ones get a column each. */
function getOptionGridClass(
  /** The options offered. */
  options: Option[],
): string {
  return options.every((option) => option.label.length < 12 && !option.hint)
    ? 'flex flex-wrap gap-3 [&>label]:min-w-28' : 'grid gap-3 sm:grid-cols-2';
}

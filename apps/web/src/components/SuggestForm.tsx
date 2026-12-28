import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId, useRef } from 'react';
import { type FieldError as RhfError, useForm, type UseFormRegisterReturn } from 'react-hook-form';
import { firstHumanCheckQuestionId, getHumanCheckQuestionText, type HumanCheckQuestionId, pickHumanCheckQuestionId } from '@formulare/common/human-check';
import { type Suggestion, type SuggestionFieldErrors, type SuggestionInput, suggestionFieldNames, suggestionRejectionSchema, suggestionSchema } from '@formulare/common/suggestion';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { suggestionsApiPath } from '@/lib/paths';

const failedSendMessage = 'Sugestia nu a putut fi trimisă. Încercați din nou.';

/** The "suggest a form" box: what form, where its official PDF is, and a question that keeps bots out. */
export function SuggestForm() {
  const { register, handleSubmit, getValues, setValue, setError, reset, watch, formState } = useForm<SuggestionInput, unknown, Suggestion>({
    mode: 'onTouched',
    resolver: zodResolver(suggestionSchema),
    // The page is built once for everyone, so it starts with the first question and picks one at random
    // once it runs in the browser (below); a bot reading the HTML cannot count on one answer.
    defaultValues: createEmptySuggestion(firstHumanCheckQuestionId),
  });
  const { errors, isSubmitting, isSubmitSuccessful } = formState;
  // People never see this field, so only bots fill it in. It stays out of the form's values and the schema.
  const honeypotInput = useRef<HTMLInputElement>(null);
  const humanCheckQuestionText = getHumanCheckQuestionText(watch('humanCheckQuestionId'));
  const formErrorMessage = errors.root?.message ?? errors.humanCheckQuestionId?.message ?? null;

  useEffect(() => setValue('humanCheckQuestionId', pickHumanCheckQuestionId()), [setValue]);

  // The schema has already checked the values. They are sent as typed; the API trims them itself.
  const sendSuggestion = async () => {
    if (honeypotInput.current != null && honeypotInput.current.value !== '') return;
    try {
      const response = await fetch(suggestionsApiPath, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(getValues()),
      });
      if (response.ok) return;
      const rejectionResult = suggestionRejectionSchema.safeParse(await response.json().catch(() => null));
      if (!rejectionResult.success) throw new Error(`The API answered ${response.status}`);
      showRejection(rejectionResult.data.fieldErrors);
    } catch (sendError) {
      console.error(sendError);
      setError('root', { message: failedSendMessage });
    }
  };

  const showRejection = (fieldErrors: SuggestionFieldErrors) => {
    for (const fieldName of suggestionFieldNames) {
      const errorMessage = fieldErrors[fieldName];
      if (errorMessage != null) setError(fieldName, { message: errorMessage });
    }
  };

  if (isSubmitSuccessful) {
    return (
      <div role="status" className="rounded-3xl bg-background p-6 sm:p-8">
          <p className="font-heading text-2xl font-bold">Mulțumim! Am primit sugestia.</p>
          <Button variant="outline" className="mt-5 h-12 rounded-full px-6 text-base" onClick={() => reset(createEmptySuggestion(pickHumanCheckQuestionId()))}>Propune încă unul</Button>
      </div>
    );
  }
  return (
    <div className="rounded-3xl bg-background p-6 sm:p-8">
        <form noValidate onSubmit={handleSubmit(sendSuggestion)}>
          <FieldGroup className="gap-5">
            <TextField label="Ce formular?" hint="De exemplu: cerere pentru cartea de identitate" fieldError={errors.formName} registeredInput={register('formName')} />
            <TextField label="Instituția" optional fieldError={errors.institution} registeredInput={register('institution')} />
            <TextField
              label="Linkul oficial către PDF" type="url" fieldError={errors.pdfUrl}
              hint="Adresa de pe site-ul instituției de unde se descarcă formularul necompletat, ca să-l luăm din sursa oficială."
              registeredInput={register('pdfUrl')}
            />
            <TextField label="E-mail" optional type="email" hint="Doar dacă vreți să vă anunțăm când îl adăugăm." fieldError={errors.email} registeredInput={register('email')} />
            <TextField
              label={humanCheckQuestionText} hint="O întrebare ușoară, ca să știm că nu sunteți un robot." fieldError={errors.humanCheckAnswer}
              registeredInput={register('humanCheckAnswer')}
            />
            <div className="hidden" aria-hidden><input ref={honeypotInput} name="website" tabIndex={-1} autoComplete="off" /></div>
            {/* The question id has no field of its own, so its message shows here, with errors that belong to no field. */}
            {formErrorMessage != null && <p role="alert" className="text-destructive">{formErrorMessage}</p>}
            <Button type="submit" className="h-14 rounded-full px-8 text-lg font-semibold sm:self-start" disabled={isSubmitting}>{isSubmitting ? 'Se trimite…' : 'Trimite sugestia'}</Button>
          </FieldGroup>
        </form>
    </div>
  );
}

interface TextFieldProps { label: string; hint?: string; optional?: boolean; type?: 'text' | 'url' | 'email'; fieldError?: RhfError; registeredInput: UseFormRegisterReturn }

function TextField({ label, hint, optional, type = 'text', fieldError, registeredInput }: TextFieldProps) {
  const inputId = useId();
  return (
    <Field className="gap-1.5" data-invalid={Boolean(fieldError)}>
      <FieldLabel htmlFor={inputId} className="text-base font-semibold text-foreground">{label}{optional && <span className="font-normal text-muted-foreground">(opțional)</span>}</FieldLabel>
      <Input id={inputId} type={type} aria-invalid={Boolean(fieldError)} className="h-14 rounded-xl bg-muted px-4 text-lg shadow-none focus-visible:bg-background md:text-lg" {...registeredInput} />
      {hint && <FieldDescription>{hint}</FieldDescription>}
      {fieldError && <FieldError>{fieldError.message}</FieldError>}
    </Field>
  );
}

/** A form with nothing typed in, asking the given question. */
function createEmptySuggestion(
  /** The human check question to show. */
  humanCheckQuestionId: HumanCheckQuestionId,
): SuggestionInput {
  return { formName: '', institution: '', pdfUrl: '', email: '', humanCheckQuestionId, humanCheckAnswer: '' };
}

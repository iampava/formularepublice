import { useId } from 'react';
import { type FieldError as RhfError, useForm, type UseFormRegisterReturn } from 'react-hook-form';
import { email } from '@formulare/engine/validators';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

interface Suggestion { name: string; institution: string; link: string; email: string; website: string }

const endpoint = import.meta.env.PUBLIC_SUGGEST_ENDPOINT;

export function SuggestForm() {
  const { register, handleSubmit, setError, reset, formState } = useForm<Suggestion>({ mode: 'onTouched' });
  const { errors, isSubmitting, isSubmitSuccessful } = formState;

  const send = async ({ website, ...suggestion }: Suggestion) => {
    if (website) return; // only bots fill in the hidden field
    try {
      if (!endpoint) throw new Error('PUBLIC_SUGGEST_ENDPOINT is not set');
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(suggestion),
      });
      if (!res.ok) throw new Error(`${res.status}`);
    } catch (e) {
      console.error(e);
      setError('root', { message: endpoint ? 'Sugestia nu a putut fi trimisă. Încercați din nou.' : 'Trimiterea sugestiilor nu este încă activă.' });
    }
  };

  if (isSubmitSuccessful) {
    return (
      <Card className="shadow-none">
        <CardContent role="status">
          <p className="font-heading text-xl font-bold">Mulțumim! Am primit sugestia.</p>
          <Button variant="outline" className="mt-4 h-11 text-base" onClick={() => reset()}>Propune încă unul</Button>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card className="shadow-none">
      <CardContent>
        <form noValidate onSubmit={handleSubmit(send)}>
          <FieldGroup className="gap-5">
            <TextField label="Ce formular?" hint="De exemplu: cerere pentru cartea de identitate" error={errors.name} input={register('name', { validate: (v) => v.trim() !== '' || 'Spuneți-ne numele formularului.' })} />
            <TextField label="Instituția" optional error={errors.institution} input={register('institution')} />
            <TextField
              label="Link către formular" optional type="url" error={errors.link}
              input={register('link', { validate: (v) => !v.trim() || URL.canParse(v.trim()) || 'Copiați adresa întreagă, cu https:// la început.' })}
            />
            <TextField
              label="E-mail" optional type="email" hint="Doar dacă vreți să vă anunțăm când îl adăugăm." error={errors.email}
              input={register('email', { validate: (v) => (v.trim() && email(v.trim())) || true })}
            />
            <div className="hidden" aria-hidden><input tabIndex={-1} autoComplete="off" {...register('website')} /></div>
            {errors.root && <p role="alert" className="text-destructive">{errors.root.message}</p>}
            <Button type="submit" size="lg" className="h-12 text-base sm:self-start" disabled={isSubmitting}>{isSubmitting ? 'Se trimite…' : 'Trimite sugestia'}</Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}

interface TextFieldProps { label: string; hint?: string; optional?: boolean; type?: string; error?: RhfError; input: UseFormRegisterReturn }

function TextField({ label, hint, optional, type = 'text', error, input }: TextFieldProps) {
  const id = useId();
  return (
    <Field className="gap-1.5" data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={id} className="text-base text-foreground">{label}{optional && <span className="font-normal text-muted-foreground">(opțional)</span>}</FieldLabel>
      <Input id={id} type={type} aria-invalid={Boolean(error)} className="h-12 text-base md:text-base" {...input} />
      {hint && <FieldDescription>{hint}</FieldDescription>}
      {error && <FieldError>{error.message}</FieldError>}
    </Field>
  );
}

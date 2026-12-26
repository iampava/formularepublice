import { ArrowRight, MapPin } from 'lucide-react';
import type { Entry } from '@formulare/forms';
import { getFormPath } from '@/lib/paths';

export type CardForm = Pick<Entry, 'id' | 'slug' | 'title' | 'description' | 'institution' | 'cities' | 'preview'>;

/** A link to a form, with a glimpse of the paper. */
export function FormCard({ form }: { form: CardForm }) {
  return (
    <a href={getFormPath(form.slug)} className="group flex h-full flex-col overflow-hidden rounded-3xl bg-muted transition hover:bg-secondary focus-visible:ring-4 focus-visible:ring-ring/40">
      <div className="flex-1 p-6 pb-0 sm:p-8 sm:pb-0">
        <span className="text-sm font-medium text-muted-foreground">{form.institution}</span>
        <strong className="mt-1 block font-heading text-2xl leading-tight font-bold">{form.title}</strong>
        <span className="mt-2 block text-muted-foreground">{form.description}</span>
        <span className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-primary">Completează<ArrowRight className="size-5 transition group-hover:translate-x-1" aria-hidden /></span>
          <span className="inline-flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="size-4" aria-hidden />{form.cities.length ? form.cities.join(', ') : 'În toată țara'}</span>
        </span>
      </div>
      {form.preview && (
        <div className="mt-6 h-44 overflow-hidden px-6 sm:px-10" aria-hidden>
          <img src={form.preview} alt="" loading="lazy" className="paper w-full translate-y-3 rounded-t-sm transition duration-300 group-hover:translate-y-0" />
        </div>
      )}
    </a>
  );
}

import { ArrowRight, MapPin } from 'lucide-react';
import type { Entry } from '@formulare/forms';
import { getFormPath } from '@/lib/paths';

export type CardForm = Pick<Entry, 'id' | 'slug' | 'title' | 'institution' | 'cities' | 'preview'>;
/** What the search needs of a form: its card, and the other words people may search for. */
export type SearchableForm = CardForm & Pick<Entry, 'description' | 'keywords'>;

/** Keeps only what a card and the search need, so a page does not ship every form's texts to the browser. */
export const pickSearchableForm = (
  /** A form from the catalog. */
  entry: Entry,
): SearchableForm => ({ ...pickCardForm(entry), description: entry.description, keywords: entry.keywords });

/** A grid of form cards. */
export function FormGrid({ forms }: { forms: CardForm[] }) {
  return (
    <ul className="mt-6 grid gap-6 md:grid-cols-2">
      {forms.map((form) => (
        <li key={form.id}><FormCard form={form} /></li>
      ))}
    </ul>
  );
}

/** A link to a form, with a glimpse of the paper. */
export function FormCard({ form }: { form: CardForm }) {
  return (
    <a href={getFormPath(form.slug)} className="group flex h-full flex-col overflow-hidden rounded-xl bg-muted transition-colors hover:bg-secondary">
      <div className="flex-1 p-6 pb-0 sm:p-8 sm:pb-0">
        <span className="font-medium text-muted-foreground">{form.institution}</span>
        <strong className="mt-1 block font-heading text-2xl leading-tight font-bold">{form.title}</strong>
        <span className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
          <span className="inline-flex items-center gap-2 font-semibold text-ink">Completează<ArrowRight className="size-5 transition group-hover:translate-x-1" aria-hidden /></span>
          <span className="inline-flex items-center gap-2 text-muted-foreground"><MapPin className="size-5" aria-hidden />{form.cities.length ? form.cities.join(', ') : 'În toată țara'}</span>
        </span>
      </div>
      {form.preview && (
        <div className="mt-6 h-44 overflow-hidden px-6 sm:px-8" aria-hidden>
          <img src={form.preview} alt="" loading="lazy" className="paper w-full translate-y-3 transition duration-300 group-hover:translate-y-0" />
        </div>
      )}
    </a>
  );
}

/** Keeps only the fields a card shows. Typed as `CardForm`, so a field added there and forgotten here does not compile. */
function pickCardForm(
  /** A form from the catalog. */
  entry: Entry,
): CardForm {
  const { id, slug, title, institution, cities, preview } = entry;
  return { id, slug, title, institution, cities, preview };
}

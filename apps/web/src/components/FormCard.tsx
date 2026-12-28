import { ArrowRight, MapPin } from 'lucide-react';
import type { Entry } from '@formulare/forms';
import { getFormPath } from '@/lib/paths';

export type CardForm = Pick<Entry, 'id' | 'slug' | 'title' | 'description' | 'institution' | 'cities' | 'preview'>;
/** What the search needs of a form: its card, and the other words people may search for. */
export type SearchableForm = CardForm & Pick<Entry, 'keywords'>;

/** Keeps only what a card and the search need, so a page does not ship every form's texts to the browser. */
export const pickSearchableForm = (
  /** A form from the catalog. */
  entry: Entry,
): SearchableForm => ({ ...pickCardForm(entry), keywords: entry.keywords });

/** A grid of form cards. */
export function FormGrid({ forms }: { forms: CardForm[] }) {
  return (
    <ul className="mt-6 grid gap-5 md:grid-cols-2">
      {forms.map((f) => (
        <li key={f.id}><FormCard form={f} /></li>
      ))}
    </ul>
  );
}

/** A link to a form, with a glimpse of the paper. */
export function FormCard({ form: f }: { form: CardForm }) {
  return (
    <a href={getFormPath(f.slug)} className="group flex h-full flex-col overflow-hidden rounded-3xl bg-muted transition hover:bg-secondary focus-visible:ring-4 focus-visible:ring-ring/40">
      <div className="flex-1 p-6 pb-0 sm:p-8 sm:pb-0">
        <span className="text-sm font-medium text-muted-foreground">{f.institution}</span>
        <strong className="mt-1 block font-heading text-2xl leading-tight font-bold">{f.title}</strong>
        <span className="mt-2 block text-muted-foreground">{f.description}</span>
        <span className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-primary">Completează<ArrowRight className="size-5 transition group-hover:translate-x-1" aria-hidden /></span>
          <span className="inline-flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="size-4" aria-hidden />{f.cities.length ? f.cities.join(', ') : 'În toată țara'}</span>
        </span>
      </div>
      {f.preview && (
        <div className="mt-6 h-44 overflow-hidden px-6 sm:px-10" aria-hidden>
          <img src={f.preview} alt="" loading="lazy" className="paper w-full translate-y-3 rounded-t-sm transition duration-300 group-hover:translate-y-0" />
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
  const { id, slug, title, description, institution, cities, preview } = entry;
  return { id, slug, title, description, institution, cities, preview };
}

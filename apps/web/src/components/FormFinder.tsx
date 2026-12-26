import { useEffect, useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import { type CardForm, FormCard } from '@/components/FormCard';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { officialForms } from '@/lib/official';
import { CITIES, type Filter, isListed } from '@/lib/search';

/** Kept in the address, so a filtered list can be shared. */
const searchParamNames: Record<keyof Filter, string> = { query: 'cauta', city: 'oras', institution: 'institutie' };
const emptyFilter: Filter = { query: '', city: '', institution: '' };

/** The list of forms, with a search box and filters by city and institution. */
export function FormFinder({ forms }: { forms: (CardForm & { keywords: string })[] }) {
  const [filter, setFilter] = useState(emptyFilter);

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    setFilter({
      query: searchParams.get(searchParamNames.query) ?? '',
      city: searchParams.get(searchParamNames.city) ?? '',
      institution: searchParams.get(searchParamNames.institution) ?? '',
    });
  }, []);

  const changeFilter = (part: Partial<Filter>) => {
    const nextFilter = { ...filter, ...part };
    setFilter(nextFilter);
    const pageUrl = new URL(location.href);
    for (const key of Object.keys(searchParamNames) as (keyof Filter)[]) {
      if (nextFilter[key]) pageUrl.searchParams.set(searchParamNames[key], nextFilter[key]);
      else pageUrl.searchParams.delete(searchParamNames[key]);
    }
    history.replaceState(null, '', pageUrl);
  };

  const institutions = [...new Set(forms.map((form) => form.institution))].sort((firstInstitution, secondInstitution) => firstInstitution.localeCompare(secondInstitution, 'ro'));
  const foundForms = forms.filter((form) => isListed(form, filter));
  const foundOfficialForms = officialForms.filter((officialForm) => isListed(officialForm, filter));
  const onlyNationwide = Boolean(filter.city) && foundForms.length > 0 && !foundForms.some((form) => form.cities.length);
  const totalCount = foundForms.length + foundOfficialForms.length;
  const isFiltered = Object.values(filter).some(Boolean);

  return (
    <>
      {/* biome-ignore lint/a11y/useSemanticElements: browsers from before 2023 do not know <search>, and lose the landmark */}
      <div role="search" className="mt-8 grid gap-3 md:grid-cols-[1fr_auto_auto]">
        <label className="relative">
          <span className="sr-only">Caută un formular</span>
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={filter.query}
            onChange={(event) => changeFilter({ query: event.target.value })}
            placeholder="Căutați: alocație, impozit, încălzire…"
            className="h-14 rounded-xl bg-muted pl-12 text-lg shadow-none focus-visible:bg-background md:text-lg"
          />
        </label>
        <Choice label="Orașul" all="Toate orașele" options={CITIES} value={filter.city} onChange={(city) => changeFilter({ city })} />
        <Choice label="Instituția" all="Toate instituțiile" options={institutions} value={filter.institution} onChange={(institution) => changeFilter({ institution })} />
      </div>
      <p role="status" className="mt-4 min-h-6 text-muted-foreground">
        {isFiltered && (totalCount === 1 ? 'Un formular găsit.' : `${totalCount} ${totalCount >= 20 ? 'de ' : ''}formulare găsite.`)}
        {onlyNationwide && ` Pentru ${filter.city} avem deocamdată doar formulare valabile în toată țara.`}
        {isFiltered && <button type="button" className="ml-3 font-medium text-foreground underline underline-offset-4" onClick={() => changeFilter(emptyFilter)}>Arată tot</button>}
      </p>

      {foundForms.length > 0 && (
        <ul className="mt-5 grid gap-5 md:grid-cols-2">
          {foundForms.map((form) => (
            <li key={form.id}><FormCard form={form} /></li>
          ))}
        </ul>
      )}
      {isFiltered && totalCount === 0 && (
        <div className="mt-5 rounded-3xl bg-secondary p-8">
          <p className="font-heading text-2xl font-bold">Nu avem încă acest formular.</p>
          <a href="#propune" className="mt-3 inline-block font-semibold text-primary underline underline-offset-4">Spuneți-ne să-l adăugăm</a>
        </div>
      )}

      {foundOfficialForms.length > 0 && (
        <div className="mt-14">
          <h3 className="text-2xl font-bold">Direct pe site-ul ANAF</h3>
          <p className="mt-2 max-w-prose text-muted-foreground">Pe portalul ANAF completați în browser, fără Adobe Reader. La depunerea online vă trebuie de obicei cont în Spațiul Privat Virtual.</p>
          <ul className="mt-5 divide-y border-y">
            {foundOfficialForms.map((officialForm) => (
              <li key={officialForm.url}>
                <a href={officialForm.url} target="_blank" rel="noopener" className="group flex items-center justify-between gap-4 py-5">
                  <span><strong className="text-lg font-semibold group-hover:underline">{officialForm.title}</strong><span className="block text-muted-foreground">{officialForm.description}</span></span>
                  <ExternalLink className="size-5 shrink-0 text-primary" aria-hidden /><span className="sr-only">(se deschide într-o filă nouă)</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

interface ChoiceProps { label: string; all: string; options: string[]; value: string; onChange: (value: string) => void }

function Choice({ label, all, options, value, onChange }: ChoiceProps) {
  return (
    <div className="[&>div]:w-full">
      <NativeSelect aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} className="h-14 rounded-xl bg-muted pl-4 text-lg shadow-none md:max-w-64">
        <NativeSelectOption value="">{all}</NativeSelectOption>
        {options.map((option) => <NativeSelectOption key={option} value={option}>{option}</NativeSelectOption>)}
      </NativeSelect>
    </div>
  );
}

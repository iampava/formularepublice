import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { FormGrid, type SearchableForm } from '@/components/FormCard';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { suggestFormPath } from '@/lib/paths';
import { CITIES, type Filter, isListed } from '@/lib/search';

/** Kept in the address, so a filtered list can be shared. */
const searchParamNames: Record<keyof Filter, string> = { query: 'cauta', city: 'oras', institution: 'institutie' };
const emptyFilter: Filter = { query: '', city: '', institution: '' };

/** The list of forms, with a search box and filters by city and institution. */
export function FormFinder({ forms }: { forms: SearchableForm[] }) {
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
    for (const key of Object.keys(searchParamNames).filter(isFilterKey)) {
      if (nextFilter[key]) pageUrl.searchParams.set(searchParamNames[key], nextFilter[key]);
      else pageUrl.searchParams.delete(searchParamNames[key]);
    }
    history.replaceState(null, '', pageUrl);
  };

  const institutions = [...new Set(forms.map((form) => form.institution))].sort((firstInstitution, secondInstitution) => firstInstitution.localeCompare(secondInstitution, 'ro'));
  const foundForms = forms.filter((form) => isListed(form, filter));
  const onlyNationwide = Boolean(filter.city) && foundForms.length > 0 && !foundForms.some((form) => form.cities.length);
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
            className="pl-12"
          />
        </label>
        <Choice label="Orașul" all="Toate orașele" options={CITIES} value={filter.city} onChange={(city) => changeFilter({ city })} />
        <Choice label="Instituția" all="Toate instituțiile" options={institutions} value={filter.institution} onChange={(institution) => changeFilter({ institution })} />
      </div>
      <p role="status" className="mt-2 flex min-h-11 flex-wrap items-center text-muted-foreground">
        {isFiltered && (foundForms.length === 1 ? 'Un formular găsit.' : `${foundForms.length} ${foundForms.length >= 20 ? 'de ' : ''}formulare găsite.`)}
        {onlyNationwide && ` Pentru ${filter.city} avem deocamdată doar formulare valabile în toată țara.`}
        {isFiltered && <button type="button" className="ml-3 min-h-11 font-medium text-link" onClick={() => changeFilter(emptyFilter)}>Arată tot</button>}
      </p>

      {foundForms.length > 0 && <FormGrid forms={foundForms} />}
      {isFiltered && foundForms.length === 0 && (
        <div className="panel mt-4 bg-secondary">
          <p className="font-heading text-2xl font-bold">Nu avem încă acest formular.</p>
          <a href={suggestFormPath} className="mt-2 inline-flex min-h-11 items-center font-semibold text-link">Spuneți-ne să-l adăugăm</a>
        </div>
      )}
    </>
  );
}

interface ChoiceProps { label: string; all: string; options: string[]; value: string; onChange: (value: string) => void }

function Choice({ label, all, options, value, onChange }: ChoiceProps) {
  return (
    <NativeSelect aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} className="md:max-w-64">
      <NativeSelectOption value="">{all}</NativeSelectOption>
      {options.map((option) => <NativeSelectOption key={option} value={option}>{option}</NativeSelectOption>)}
    </NativeSelect>
  );
}

/** Whether a key of `searchParamNames` is one of the parts of a filter. */
function isFilterKey(
  /** A key read back from `searchParamNames`. */
  key: string,
): key is keyof Filter {
  return Object.hasOwn(searchParamNames, key);
}

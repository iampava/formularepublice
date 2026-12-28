// Declaration of a plot of land for the local land tax, natural persons. National model 2016 ITL-003 (Anexa nr. 3).
// Source: https://ditl5.ro/persoane-fizice/formulare/ (1.Anexa_3-Declaratia-fiscala-pentru-stabilirea-impozitului-taxei-pe-teren-PF.pdf), with a blank header.
// The 30-day term and the list of papers come from https://taxelocale6.ro/impozite_taxe_primariesector6/persoane-fizice
// The paper has 5 rows for land; we offer 3. Printed words to choose from are underlined.

import { getFlag, getLabelledAnswer, getList, getText } from '@formulare/engine/answers';
import { getDateParts, getToday } from '@formulare/engine/dates';
import { ID_TYPES, isAlwaysTrue, combineConditions, has, is, isFilled, isInBucharest, showOnlyWhen, createOption } from '@formulare/engine/kit';
import { joinParts } from '@formulare/engine/text';
import type { Data, Field, Form, Option, Step, When } from '@formulare/engine/types';
import { createAddressQuestions, getVillageOrSector } from '../../shared/addresses';
import { createUnderlineField, createWrittenPlaceField } from '../../shared/written-places';

const isRepresented: When = (d) => getFlag(d, 'represented');
const ID_SHORT: Record<string, string> = { CI: 'CI', BI: 'BI', passport: 'PAȘAP.' };

const PLOTS = [1, 2, 3];
const hasPlot = (n: number): When => (d) => PLOTS.slice(0, n - 1).every((k) => Boolean(d[`plot${k}_more`]));

// ---- What the land is used for: the columns of the table

type Area = [column: string, label: string];
interface Use { value: string; label: string; hint?: string; areas: Area[] }
const COMMON_USES: Use[] = [
  { value: 'buildings', label: 'Casă sau altă construcție', hint: 'Pe formular: „terenuri cu construcții”', areas: [['buildings', 'Teren cu construcții (m²)']] },
  { value: 'arable', label: 'Teren arabil', hint: 'Se ară și se cultivă', areas: [['arable', 'Teren arabil (m²)']] },
  { value: 'pasture', label: 'Pășune', areas: [['pasture', 'Pășune (m²)']] },
  { value: 'hayfield', label: 'Fâneață', areas: [['hayfield', 'Fâneață (m²)']] },
  { value: 'vineyard', label: 'Vie', areas: [['vineyard_bearing', 'Vie care rodește (m²)'], ['vineyard_young', 'Vie care nu rodește încă (m²)']] },
  { value: 'orchard', label: 'Livadă', areas: [['orchard_bearing', 'Livadă care rodește (m²)'], ['orchard_young', 'Livadă care nu rodește încă (m²)']] },
  { value: 'forest', label: 'Pădure', areas: [['forest_young', 'Pădure de până la 20 de ani sau cu rol de protecție (m²)'], ['forest_old', 'Pădure de peste 20 de ani (m²)']] },
];
const RARE_USES: Use[] = [
  { value: 'water', label: 'Teren cu ape', areas: [['water_fish', 'Ape cu amenajare piscicolă (m²)'], ['water_other', 'Ape fără amenajare piscicolă (m²)']] },
  { value: 'road', label: 'Drum sau cale ferată', areas: [['road_free', 'Drum, partea liberă (m²)'], ['road_occupied', 'Drum, partea ocupată (m²)']] },
  { value: 'unproductive', label: 'Teren neproductiv', areas: [['unproductive', 'Teren neproductiv (m²)']] },
];
const createUseOption = ({ value, label, hint }: Use): Option => createOption(value, label, undefined, hint);

/** The answers about one plot, under short names. */
const usesPlot = (n: number, use: Use): When => (d) =>
  (RARE_USES.includes(use) ? has(d, `plot${n}_uses`, 'other') && has(d, `plot${n}_rareUses`, use.value) : has(d, `plot${n}_uses`, use.value));
const createAreaFields = (n: number): Field[] => [...COMMON_USES, ...RARE_USES].flatMap((use) => use.areas.map(([column, label], i): Field => ({
  key: `plot${n}_area_${column}`, label, w: use.areas.length > 1 ? 3 : 6, check: 'number', numeric: true, pdf: `row${n}_area_${column}`, show: usesPlot(n, use),
  req: getAreaRequirement(n, use.areas, i),
})));

// ---- One plot: three screens

const createPlotDateFields = (pdf: string, answer: string, applies: When): Field[] => {
  const getPart = (get: (p: { day: string; month: string; year: string }) => string | null) => (d: Data) => {
    const parts = applies(d) ? getDateParts(getText(d, answer)) : null;
    return parts && get(parts);
  };
  // "20" is printed. For earlier years it is struck through and the whole year is written.
  const isPrinted = (year: string) => year.startsWith('20');
  return [
    createWrittenPlaceField(`${pdf}_day`, getPart((p) => p.day)), createWrittenPlaceField(`${pdf}_month`, getPart((p) => p.month)),
    createWrittenPlaceField(`${pdf}_year`, getPart((p) => (isPrinted(p.year) ? p.year.slice(2) : null))),
    createWrittenPlaceField(`${pdf}_strike`, getPart((p) => (isPrinted(p.year) ? null : '—'))),
    createWrittenPlaceField(`${pdf}_full_year`, getPart((p) => (isPrinted(p.year) ? null : p.year))),
  ];
};

/** All plots of one declaration belong to the same tax office, so town and sector are asked once. */
const getPlotSector = (d: Data) => (isInBucharest('plot1')(d) ? getLabelledAnswer(d, 'plot1_sector', 'Sector') : null);
const getLastYearDigits = (year: string | null) => (year != null && /^\d{4}$/.test(year) ? year.slice(2) : year ?? null);

const createPlotSteps = (n: number): Step[] => {
  const getKey = (name: string) => `plot${n}_${name}`;
  const isShown = hasPlot(n);
  const isAcquired = combineConditions(isShown, is(getKey('how'), 'acquired'));
  const isShared = combineConditions(isAcquired, is(getKey('ownership'), 'shared'));
  const hasRegister = combineConditions(isShown, (d) => Boolean(d[getKey('register')]));
  const group = n === 1 ? 'Terenul' : n === 2 ? 'Al doilea teren' : 'Al treilea teren';
  const getTitle = (first: string, later: string) => (n === 1 ? first : later);
  return [
    {
      group, show: isShown, title: getTitle('De când aveți terenul?', `${group}: de când îl aveți?`),
      sections: [
        { fields: showOnlyWhen(isShown, [
          { key: getKey('how'), type: 'choice', label: 'Cum îl aveți?', req: true, options: [
            createOption('acquired', 'Este al meu', undefined, 'Cumpărat, primit sau moștenit. Pe formular: „dobândit”'),
            createOption('rented', 'Îl am cu chirie'),
            createOption('concession', 'Îl am în concesiune'),
            createOption('administration', 'Îl am în administrare'),
            createOption('use', 'Îl am în folosință')] },
          { key: getKey('documentDate'), label: 'Data actului', type: 'date', w: 3, req: true, hint: 'De exemplu, a contractului sau a certificatului de moștenitor', fills: (v) => ({ [getKey('since')]: v }) },
          { key: getKey('documentNumber'), label: 'Numărul actului', w: 3, req: true, pdf: getKey('document_number') },
          { key: getKey('since'), label: 'De când aveți terenul?', type: 'date', w: 3, req: true, hint: 'Schimbați data doar dacă nu este cea din act.' },
        ]) },
        { fields: [
          { key: getKey('ownership'), type: 'choice', label: 'Mai are și alți proprietari?', req: true, show: isAcquired, options: [
            createOption('sole', 'Nu, este doar al meu'), createOption('shared', 'Da', undefined, 'De exemplu, soțul sau soția, ori ceilalți moștenitori')] },
          { key: getKey('shareText'), label: 'Partea dvs.', w: 2, show: isShared, hint: 'Ex.: 1/2. Lăsați gol dacă actul nu o spune.' },
          { key: getKey('coOwners'), label: 'Numele celorlalți proprietari', w: 4, req: true, show: isShared, pdf: getKey('co_owners') },
          createWrittenPlaceField(getKey('share'), (d) => (isShared(d) ? getText(d, getKey('shareText')) : isAcquired(d) && d[getKey('ownership')] === 'sole' ? '1/1' : null)),
          createUnderlineField(getKey('acquired'), 31.6, isAcquired),
          createUnderlineField(getKey('rented'), 30, combineConditions(isShown, is(getKey('how'), 'rented'))),
          createUnderlineField(getKey('concession'), 42.5, combineConditions(isShown, is(getKey('how'), 'concession'))),
          createUnderlineField(getKey('administration'), 87.3, combineConditions(isShown, is(getKey('how'), 'administration'))),
          createUnderlineField(getKey('use'), 74, combineConditions(isShown, is(getKey('how'), 'use'))),
          ...createPlotDateFields(getKey('since'), getKey('since'), isShown),
          ...createPlotDateFields(getKey('document'), getKey('documentDate'), isShown),
        ] },
      ],
    },
    {
      group, show: isShown, title: getTitle('Unde este terenul?', `${group}: unde este?`),
      intro: n === 1 ? undefined : 'Tot în localitatea primului teren.',
      sections: [
        { fields: showOnlyWhen(isShown, [
          ...(n === 1 ? [
            { key: 'plot1_isHome', type: 'quick', label: 'Este la adresa mea', show: isFilled('owner_city'),
              set: (d: Data) => ({
                plot1_city: isInBucharest('owner')(d) ? 'București' : getText(d, 'owner_city') ?? '', plot1_sector: getText(d, 'owner_sector') ?? '', plot1_village: getText(d, 'owner_village') ?? '',
                plot1_street: getText(d, 'owner_street') ?? '', plot1_number: getText(d, 'owner_number') ?? '',
              }) },
            { key: 'plot1_city', label: 'Localitatea', w: 3, req: true, pdf: 'plot1_city', hint: 'Municipiul, orașul sau comuna' },
            { key: 'plot1_sector', label: 'Sectorul', w: 3, req: true, check: 'sector', numeric: true, show: isInBucharest('plot1') },
          ] satisfies Field[] : [createWrittenPlaceField(getKey('city'), (d) => (isShown(d) ? getText(d, 'plot1_city') : null))]),
          { key: getKey('village'), label: 'Satul', w: 3, hint: 'Doar la comune', show: (d) => isFilled('plot1_city')(d) && !isInBucharest('plot1')(d) },
          { key: getKey('street'), label: 'Strada', w: 4, pdf: getKey('street'), hint: 'Dacă are' },
          { key: getKey('number'), label: 'Nr.', w: 2, pdf: getKey('number') },
          { key: getKey('parcel'), label: 'Parcela', hint: 'Dacă terenul nu are stradă și număr. Ex.: tarla 12, parcela 34', show: (d) => !isFilled(getKey('street'))(d) },
          { key: getKey('inside'), type: 'choice', label: 'Este în localitate sau în afara ei?', req: true, options: [
            createOption('I', 'În localitate', undefined, 'În act scrie „intravilan”'), createOption('E', 'În afara localității', undefined, 'În act scrie „extravilan”'), createOption('unknown', 'Nu știu')] },
          { key: getKey('register'), type: 'check', label: 'Am datele din registrul agricol', hint: 'Dacă nu le aveți, treceți mai departe.' },
        ]) },
        { title: 'Registrul agricol', fields: showOnlyWhen(hasRegister, [
          { key: getKey('registerFrom'), label: 'Din anul', w: 3, check: 'number', numeric: true, hint: 'Ex.: 2025' },
          { key: getKey('registerTo'), label: 'Până în anul', w: 3, check: 'number', numeric: true, hint: 'Ex.: 2029' },
          { key: getKey('registerType'), label: 'Tipul', w: 2, pdf: getKey('register_type') },
          { key: getKey('registerVolume'), label: 'Volumul', w: 2, pdf: getKey('register_volume') },
          { key: getKey('registerPosition'), label: 'Poziția', w: 2, pdf: getKey('register_position') },
        ]) },
        { fields: [
          createWrittenPlaceField(getKey('village_or_sector'), (d) => (isShown(d) ? getPlotSector(d) ?? (isInBucharest('plot1')(d) ? null : getText(d, getKey('village'))) : null)),
          createWrittenPlaceField(getKey('register_from'), (d) => (hasRegister(d) ? getLastYearDigits(getText(d, getKey('registerFrom'))) : null)),
          createWrittenPlaceField(getKey('register_to'), (d) => (hasRegister(d) ? getLastYearDigits(getText(d, getKey('registerTo'))) : null)),
          createWrittenPlaceField(`row${n}_parcel`, (d) => {
            if (!isShown(d)) return null;
            if (!isFilled(getKey('street'))(d)) return getText(d, getKey('parcel')) || getText(d, getKey('village')) || getText(d, 'plot1_city');
            return joinParts([getText(d, getKey('street')), getLabelledAnswer(d, getKey('number'), 'nr.')], ' ');
          }),
          createWrittenPlaceField(`row${n}_inside`, (d) => {
            const locationCode = getText(d, getKey('inside'));
            return isShown(d) && locationCode != null && ['I', 'E'].includes(locationCode) ? locationCode : null;
          }),
        ] },
      ],
    },
    {
      group, show: isShown, title: getTitle('La ce este folosit terenul?', `${group}: la ce este folosit?`),
      sections: [
        { fields: showOnlyWhen(isShown, [
          { key: getKey('uses'), type: 'multi', label: 'Bifați tot ce se potrivește', req: true, options: [
            ...COMMON_USES.map(createUseOption), createOption('other', 'Altceva', undefined, 'Ape, drumuri sau teren neproductiv')] },
          { key: getKey('rareUses'), type: 'multi', label: 'Ce anume?', req: true, options: RARE_USES.map(createUseOption), show: (d) => has(d, getKey('uses'), 'other') },
        ]) },
        { title: 'Ce suprafață are?', fields: [
          ...showOnlyWhen(combineConditions(isShown, (d) => getList(d, getKey('uses')).length > 0), [
            { key: getKey('unitNote'), type: 'note', label: '1 ar = 100 m². 1 hectar = 10.000 m².' },
            ...createAreaFields(n),
          ]),
          ...(n < PLOTS.length ? showOnlyWhen(isShown, [{ key: getKey('more'), type: 'check', label: 'Mai am de declarat un teren în aceeași localitate', hint: 'Pentru terenuri din altă localitate, completați o declarație separată.' }]) : []),
        ] },
      ],
    },
  ];
};

// ---- Papers

const hasRelief: When = (d) => ['exemption', 'reduction'].includes(getText(d, 'relief') ?? '');
const PAPERS: [value: string, label: string, attach: string, show?: When][] = [
  ['identity', 'Buletinul sau pașaportul', 'Copie după actul de identitate'],
  ['document', 'Actul terenului', 'Copie după actul terenului'],
  ['cadastre', 'Documentul cadastral', 'Copie după fișa bunului imobil'],
  ['mandate', 'Împuternicirea', 'Împuternicirea', isRepresented],
  ['relief', 'Actele pentru scutire sau reducere', 'Copie după actele pentru scutire sau reducere', hasRelief],
  ['other', 'Altceva', ''],
];
const getPapers = (d: Data): string[] => PAPERS
  .filter(([value, , , show]) => has(d, 'papers', value) && (!show || show(d)))
  .map(([value, , attach]) => (value === 'other' ? getText(d, 'otherPaper') ?? '' : attach)).filter(Boolean);

const form: Form = {
  prepare: ['Buletinul', 'Actul terenului: contractul, certificatul de moștenitor etc.', 'Suprafața terenului în m²', 'Dacă terenul este în registrul agricol: volumul și poziția, dacă le știți'],
  fileName: (d) => `declaratie-teren-${d.owner_name || 'impozit'}`,
  defaults: () => ({ owner_idType: 'CI', proxy_idType: 'CI', signingDate: getToday() }),
  unused: [
    'office_number', 'office_clerk', 'signature', // filled in by the tax office; signed by hand
    'owner_country', 'proxy_fax', // after the printed "ROMANIA /": only for addresses abroad
    'paper7', 'paper8', 'paper9', // more lines than we need
    ...PLOTS.flatMap((n) => [`row${n}_locality_rank`, `row${n}_zone`]), // set by the local council, most people don't know them
    ...[4, 5].flatMap((n) => [
      ...['since_day', 'since_month', 'since_year', 'document_number', 'document_day', 'document_month', 'document_year', 'city', 'village_or_sector', 'street', 'number',
        'register_type', 'register_volume', 'register_position', 'share', 'co_owners'].map((p) => `plot${n}_${p}`),
      ...['parcel', 'inside', 'locality_rank', 'zone', ...[...COMMON_USES, ...RARE_USES].flatMap((u) => u.areas.map(([column]) => `area_${column}`))].map((p) => `row${n}_${p}`),
    ]),
  ],
  steps: [
    {
      group: 'Datele dvs.', title: 'Cine sunteți?',
      sections: [
        { fields: [
          { key: 'owner_name', label: 'Numele și prenumele', req: true, pdf: 'owner_name', auto: 'name', hint: 'Ca în buletin' },
          { key: 'owner_cnp', label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: 'owner_cnp' },
          { key: 'owner_idType', label: 'Actul de identitate', type: 'select', req: true, options: ID_TYPES },
          createWrittenPlaceField('owner_id_type', (d) => ID_SHORT[getText(d, 'owner_idType') ?? ''] ?? null),
          { key: 'owner_idSeries', label: 'Seria', w: 2, pdf: 'owner_id_series', hint: 'Dacă are' },
          { key: 'owner_idNumber', label: 'Numărul', w: 4, req: true, pdf: 'owner_id_number' },
          { key: 'owner_phone', label: 'Telefon', w: 3, check: 'phone', tel: true, auto: 'tel', pdf: 'owner_phone' },
          { key: 'owner_email', label: 'E-mail', w: 3, check: 'email', auto: 'email', pdf: 'owner_email' },
        ] },
        { fields: [{ key: 'represented', type: 'check', label: 'Completez pentru altcineva, ca împuternicit',
          hint: 'Scrieți aici și la adresă datele persoanei care are terenul. Pe ale dvs. le cerem separat.' }] },
      ],
    },
    {
      group: 'Datele dvs.', title: 'Unde locuiți?', intro: 'Adresa din buletin. Dacă ați bifat că sunteți împuternicit, adresa persoanei care are terenul.',
      sections: [{ fields: [...createAddressQuestions('owner', isAlwaysTrue, true), createWrittenPlaceField('owner_village_or_sector', getVillageOrSector('owner'))] }],
    },
    {
      group: 'Împuternicitul', title: 'Cine este împuternicitul?', show: isRepresented,
      sections: [{ fields: [
        ...showOnlyWhen(isRepresented, [
          { key: 'proxy_name', label: 'Numele și prenumele împuternicitului', req: true, pdf: 'proxy_name' },
          { key: 'proxy_cnp', label: 'CNP-ul împuternicitului', req: true, check: 'cnp', numeric: true, pdf: 'proxy_cnp' },
          { key: 'proxy_idType', label: 'Actul de identitate al împuternicitului', type: 'select', req: true, options: ID_TYPES },
          { key: 'proxy_idSeries', label: 'Seria', w: 2, pdf: 'proxy_id_series', hint: 'Dacă are' },
          { key: 'proxy_idNumber', label: 'Numărul', w: 4, req: true, pdf: 'proxy_id_number' },
          { key: 'proxy_phone', label: 'Telefonul împuternicitului', w: 3, check: 'phone', tel: true, pdf: 'proxy_phone' },
          { key: 'proxy_email', label: 'E-mailul împuternicitului', w: 3, check: 'email', pdf: 'proxy_email' },
        ]),
        createUnderlineField('proxy_id_bi', 13.6, combineConditions(isRepresented, is('proxy_idType', 'BI'))),
        createUnderlineField('proxy_id_ci', 13.4, combineConditions(isRepresented, is('proxy_idType', 'CI'))),
        createUnderlineField('proxy_id_other', 13.9, combineConditions(isRepresented, is('proxy_idType', 'passport'))),
      ] }],
    },
    {
      group: 'Împuternicitul', title: 'Ce adresă are împuternicitul?', show: isRepresented,
      sections: [{ fields: [
        // The paper has a blank for the sector, but none for the village: it goes next to the town.
        ...createAddressQuestions('proxy', isRepresented).map((f): Field => (f.key === 'proxy_sector' ? { ...f, pdf: 'proxy_sector' } : f.key === 'proxy_city' ? { ...f, pdf: undefined } : f)),
        createWrittenPlaceField('proxy_city', (d) => (!isRepresented(d) ? null : isInBucharest('proxy')(d) ? 'București' : joinParts([getText(d, 'proxy_village'), getText(d, 'proxy_city')]))),
      ] }],
    },
    ...PLOTS.flatMap(createPlotSteps),
    {
      group: 'Scutiri și acte', title: 'Aveți dreptul la o scutire sau la o reducere?',
      sections: [{ fields: [
        { key: 'relief', type: 'choice', label: 'La plata impozitului pe acest teren', req: true, options: [
          createOption('none', 'Nu, sau nu știu'), createOption('exemption', 'Da, la scutire'), createOption('reduction', 'Da, la reducere')] },
        ...showOnlyWhen(hasRelief, [
          { key: 'reliefShare', label: 'Cât (%)', w: 2, pdf: 'relief_share', hint: 'Ex.: 50%' },
          { key: 'reliefQuality', label: 'În ce calitate?', w: 4, req: true, pdf: 'relief_quality', hint: 'Motivul pentru care aveți acest drept, pe scurt' },
          { key: 'reliefDocuments', label: 'Cu ce acte dovediți?', req: true, pdf: 'relief_documents' },
        ]),
        createUnderlineField('relief_exemption', 26.8, is('relief', 'exemption')),
        createUnderlineField('relief_reduction', 28.2, is('relief', 'reduction')),
      ] }],
    },
    {
      group: 'Scutiri și acte', title: 'Ce acte depuneți cu declarația?', intro: 'Le trecem pe formular. Bifați doar ce depuneți.',
      sections: [{ fields: [
        { key: 'papers', type: 'multi', label: 'Actele', req: true, options: PAPERS.map(([value, label, , show]) => ({ ...createOption(value, label), show })) },
        { key: 'otherPaper', label: 'Ce alt act?', req: true, show: (d) => has(d, 'papers', 'other') },
        ...[1, 2, 3, 4, 5, 6].map((n) => createWrittenPlaceField(`paper${n}`, (d) => getPapers(d).at(n - 1) ?? null)),
      ] }],
    },
    {
      group: 'Gata', title: 'Descărcați declarația', final: true,
      sections: [{ title: 'Ultimele detalii', fields: [
        { key: 'emailOnly', type: 'choice', label: 'Vreți să primiți actele de la taxe locale doar prin e-mail?', req: true, show: isFilled('owner_email'),
          options: [createOption('yes', 'Da, doar prin e-mail', 'email_only'), createOption('no', 'Nu')] },
        { key: 'taxRole', label: 'Numărul de rol', w: 3, pdf: 'tax_role_number', hint: 'Dacă aveți deja unul la această primărie. Puteți lăsa gol.' },
        { key: 'signingDate', label: 'Data semnării', type: 'date', long: true, w: 3, req: true, pdf: 'signing_date' },
        createWrittenPlaceField('signing_name', (d) => getText(d, isRepresented(d) ? 'proxy_name' : 'owner_name')),
      ] }],
    },
  ],
  after: (d) => [
    'Tipăriți declarația și semnați-o jos, în dreapta. Variantele alese de dvs. sunt subliniate în text.',
    'Depuneți-o la biroul de taxe și impozite locale din localitatea în care se află terenul.',
    ...(d.plot1_how === 'acquired' ? ['Declarația se depune în 30 de zile de la data la care ați dobândit terenul.'] : []),
    'Rangul localității și zona au rămas goale în tabel. Dacă nu le știți, întrebați la ghișeu.',
    ...(PLOTS.some((n) => hasPlot(n)(d) && d[`plot${n}_inside`] === 'unknown') ? ['A rămas gol și dacă terenul este intravilan (I) sau extravilan (E). Scrie de obicei în actul terenului.'] : []),
    ...(isInBucharest('plot1')(d) && String(d.plot1_sector) === '6' ? ['Sectorul 6 are pe site-ul taxelocale6.ro propria variantă a acestui formular, din 2026. Întrebați dacă o acceptă și pe aceasta: 021 413 77 90.'] : []),
  ],
  attachments: getPapers,
};

export default form;

/** With two columns for the same use, one of them is enough: the first is required while the second is empty, and the second never is. */
function getAreaRequirement(
  /** The number of the plot, from 1. */
  plotNumber: number,
  /** The columns of the paper for one use of the land. */
  areas: Area[],
  /** Which of those columns the field is for. */
  areaIndex: number,
): boolean | When {
  const secondArea = areas.at(1);
  if (secondArea == null) return true;
  if (areaIndex !== 0) return false;
  const [secondColumn] = secondArea;
  return (d) => !isFilled(`plot${plotNumber}_area_${secondColumn}`)(d);
}

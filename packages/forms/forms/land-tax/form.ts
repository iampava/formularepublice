// Declaration of a plot of land for the local land tax, natural persons. National model 2016 ITL-003 (Anexa nr. 3).
// Source: https://ditl5.ro/persoane-fizice/formulare/ (1.Anexa_3-Declaratia-fiscala-pentru-stabilirea-impozitului-taxei-pe-teren-PF.pdf), with a blank header.
// The 30-day term and the list of papers come from https://taxelocale6.ro/impozite_taxe_primariesector6/persoane-fizice
// The paper has 5 rows for land; we offer 3. Printed words to choose from are underlined.

import { always, and, has, inBucharest, only, opt } from '@formulare/engine/kit';
import type { Data, Field, Form, Option, Step, When } from '@formulare/engine/types';
import { ID_TYPES, address, dateParts, is, isFilled, joined, today, underline, villageOrSector, written } from './shared';

const isRepresented: When = (d) => Boolean(d.represented);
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
const useOption = ({ value, label, hint }: Use): Option => opt(value, label, undefined, hint);

/** The answers about one plot, under short names. */
const usesPlot = (n: number, use: Use): When => (d) =>
  (RARE_USES.includes(use) ? has(d, `plot${n}_uses`, 'other') && has(d, `plot${n}_rareUses`, use.value) : has(d, `plot${n}_uses`, use.value));
const areaFields = (n: number): Field[] => [...COMMON_USES, ...RARE_USES].flatMap((use) => use.areas.map(([column, label], i): Field => ({
  key: `plot${n}_area_${column}`, label, w: use.areas.length > 1 ? 3 : 6, check: 'number', numeric: true, pdf: `row${n}_area_${column}`, show: usesPlot(n, use),
  // With two columns for the same use, one of them is enough.
  req: use.areas.length === 1 || (i === 0 && ((d) => !isFilled(`plot${n}_area_${use.areas[1][0]}`)(d))),
})));

// ---- One plot: three screens

const plotDate = (pdf: string, answer: string, applies: When): Field[] => {
  const part = (get: (p: { day: string; month: string; year: string }) => string | undefined) => (d: Data) => {
    const parts = applies(d) ? dateParts(d[answer]) : undefined;
    return parts && get(parts);
  };
  // "20" is printed. For earlier years it is struck through and the whole year is written.
  const isPrinted = (year: string) => year.startsWith('20');
  return [
    written(`${pdf}_day`, part((p) => p.day)), written(`${pdf}_month`, part((p) => p.month)),
    written(`${pdf}_year`, part((p) => (isPrinted(p.year) ? p.year.slice(2) : undefined))),
    written(`${pdf}_strike`, part((p) => (isPrinted(p.year) ? undefined : '—'))),
    written(`${pdf}_full_year`, part((p) => (isPrinted(p.year) ? undefined : p.year))),
  ];
};

/** All plots of one declaration belong to the same tax office, so town and sector are asked once. */
const plotSector = (d: Data) => (inBucharest('plot1')(d) && d.plot1_sector ? `Sector ${d.plot1_sector}` : undefined);
const lastYearDigits = (year: string | undefined) => (/^\d{4}$/.test(year ?? '') ? year!.slice(2) : year);

const plotSteps = (n: number): Step[] => {
  const key = (name: string) => `plot${n}_${name}`;
  const shown = hasPlot(n);
  const isAcquired = and(shown, is(key('how'), 'acquired'));
  const isShared = and(isAcquired, is(key('ownership'), 'shared'));
  const hasRegister = and(shown, (d) => Boolean(d[key('register')]));
  const group = n === 1 ? 'Terenul' : n === 2 ? 'Al doilea teren' : 'Al treilea teren';
  const title = (first: string, later: string) => (n === 1 ? first : later);
  return [
    {
      group, show: shown, title: title('De când aveți terenul?', `${group}: de când îl aveți?`),
      sections: [
        { fields: only(shown, [
          { key: key('how'), type: 'choice', label: 'Cum îl aveți?', req: true, options: [
            opt('acquired', 'Este al meu', undefined, 'Cumpărat, primit sau moștenit. Pe formular: „dobândit”'),
            opt('rented', 'Îl am cu chirie'),
            opt('concession', 'Îl am în concesiune'),
            opt('administration', 'Îl am în administrare'),
            opt('use', 'Îl am în folosință')] },
          { key: key('documentDate'), label: 'Data actului', type: 'date', w: 3, req: true, hint: 'De exemplu, a contractului sau a certificatului de moștenitor', fills: (v) => ({ [key('since')]: v }) },
          { key: key('documentNumber'), label: 'Numărul actului', w: 3, req: true, pdf: key('document_number') },
          { key: key('since'), label: 'De când aveți terenul?', type: 'date', w: 3, req: true, hint: 'Schimbați data doar dacă nu este cea din act.' },
        ]) },
        { fields: [
          { key: key('ownership'), type: 'choice', label: 'Mai are și alți proprietari?', req: true, show: isAcquired, options: [
            opt('sole', 'Nu, este doar al meu'), opt('shared', 'Da', undefined, 'De exemplu, soțul sau soția, ori ceilalți moștenitori')] },
          { key: key('shareText'), label: 'Partea dvs.', w: 2, show: isShared, hint: 'Ex.: 1/2. Lăsați gol dacă actul nu o spune.' },
          { key: key('coOwners'), label: 'Numele celorlalți proprietari', w: 4, req: true, show: isShared, pdf: key('co_owners') },
          written(key('share'), (d) => (isShared(d) ? d[key('shareText')] : isAcquired(d) && d[key('ownership')] === 'sole' ? '1/1' : undefined)),
          underline(key('acquired'), 31.6, isAcquired),
          underline(key('rented'), 30, and(shown, is(key('how'), 'rented'))),
          underline(key('concession'), 42.5, and(shown, is(key('how'), 'concession'))),
          underline(key('administration'), 87.3, and(shown, is(key('how'), 'administration'))),
          underline(key('use'), 74, and(shown, is(key('how'), 'use'))),
          ...plotDate(key('since'), key('since'), shown),
          ...plotDate(key('document'), key('documentDate'), shown),
        ] },
      ],
    },
    {
      group, show: shown, title: title('Unde este terenul?', `${group}: unde este?`),
      intro: n === 1 ? undefined : 'Tot în localitatea primului teren.',
      sections: [
        { fields: only(shown, [
          ...(n === 1 ? [
            { key: 'plot1_isHome', type: 'quick', label: 'Este la adresa mea', show: isFilled('owner_city'),
              set: (d: Data) => ({
                plot1_city: inBucharest('owner')(d) ? 'București' : d.owner_city, plot1_sector: d.owner_sector ?? '', plot1_village: d.owner_village ?? '',
                plot1_street: d.owner_street ?? '', plot1_number: d.owner_number ?? '',
              }) },
            { key: 'plot1_city', label: 'Localitatea', w: 3, req: true, pdf: 'plot1_city', hint: 'Municipiul, orașul sau comuna' },
            { key: 'plot1_sector', label: 'Sectorul', w: 3, req: true, check: 'sector', numeric: true, show: inBucharest('plot1') },
          ] satisfies Field[] : [written(key('city'), (d) => (shown(d) ? d.plot1_city : undefined))]),
          { key: key('village'), label: 'Satul', w: 3, hint: 'Doar la comune', show: (d) => isFilled('plot1_city')(d) && !inBucharest('plot1')(d) },
          { key: key('street'), label: 'Strada', w: 4, pdf: key('street'), hint: 'Dacă are' },
          { key: key('number'), label: 'Nr.', w: 2, pdf: key('number') },
          { key: key('parcel'), label: 'Parcela', hint: 'Dacă terenul nu are stradă și număr. Ex.: tarla 12, parcela 34', show: (d) => !isFilled(key('street'))(d) },
          { key: key('inside'), type: 'choice', label: 'Este în localitate sau în afara ei?', req: true, options: [
            opt('I', 'În localitate', undefined, 'În act scrie „intravilan”'), opt('E', 'În afara localității', undefined, 'În act scrie „extravilan”'), opt('unknown', 'Nu știu')] },
          { key: key('register'), type: 'check', label: 'Am datele din registrul agricol', hint: 'Dacă nu le aveți, treceți mai departe.' },
        ]) },
        { title: 'Registrul agricol', fields: only(hasRegister, [
          { key: key('registerFrom'), label: 'Din anul', w: 3, check: 'number', numeric: true, hint: 'Ex.: 2025' },
          { key: key('registerTo'), label: 'Până în anul', w: 3, check: 'number', numeric: true, hint: 'Ex.: 2029' },
          { key: key('registerType'), label: 'Tipul', w: 2, pdf: key('register_type') },
          { key: key('registerVolume'), label: 'Volumul', w: 2, pdf: key('register_volume') },
          { key: key('registerPosition'), label: 'Poziția', w: 2, pdf: key('register_position') },
        ]) },
        { fields: [
          written(key('village_or_sector'), (d) => (shown(d) ? plotSector(d) ?? (inBucharest('plot1')(d) ? undefined : d[key('village')]) : undefined)),
          written(key('register_from'), (d) => (hasRegister(d) ? lastYearDigits(d[key('registerFrom')]) : undefined)),
          written(key('register_to'), (d) => (hasRegister(d) ? lastYearDigits(d[key('registerTo')]) : undefined)),
          written(`row${n}_parcel`, (d) => {
            if (!shown(d)) return undefined;
            if (!isFilled(key('street'))(d)) return d[key('parcel')] || d[key('village')] || d.plot1_city;
            return joined([d[key('street')], d[key('number')] && `nr. ${d[key('number')]}`], ' ');
          }),
          written(`row${n}_inside`, (d) => (shown(d) && ['I', 'E'].includes(d[key('inside')]) ? d[key('inside')] : undefined)),
        ] },
      ],
    },
    {
      group, show: shown, title: title('La ce este folosit terenul?', `${group}: la ce este folosit?`),
      sections: [
        { fields: only(shown, [
          { key: key('uses'), type: 'multi', label: 'Bifați tot ce se potrivește', req: true, options: [
            ...COMMON_USES.map(useOption), opt('other', 'Altceva', undefined, 'Ape, drumuri sau teren neproductiv')] },
          { key: key('rareUses'), type: 'multi', label: 'Ce anume?', req: true, options: RARE_USES.map(useOption), show: (d) => has(d, key('uses'), 'other') },
        ]) },
        { title: 'Ce suprafață are?', fields: [
          ...only(and(shown, (d) => Boolean(d[key('uses')]?.length)), [
            { key: key('unitNote'), type: 'note', label: '1 ar = 100 m². 1 hectar = 10.000 m².' },
            ...areaFields(n),
          ]),
          ...(n < PLOTS.length ? only(shown, [{ key: key('more'), type: 'check', label: 'Mai am de declarat un teren în aceeași localitate', hint: 'Pentru terenuri din altă localitate, completați o declarație separată.' }]) : []),
        ] },
      ],
    },
  ];
};

// ---- Papers

const hasRelief: When = (d) => ['exemption', 'reduction'].includes(d.relief);
const PAPERS: [value: string, label: string, attach: string, show?: When][] = [
  ['identity', 'Buletinul sau pașaportul', 'Copie după actul de identitate'],
  ['document', 'Actul terenului', 'Copie după actul terenului'],
  ['cadastre', 'Documentul cadastral', 'Copie după fișa bunului imobil'],
  ['mandate', 'Împuternicirea', 'Împuternicirea', isRepresented],
  ['relief', 'Actele pentru scutire sau reducere', 'Copie după actele pentru scutire sau reducere', hasRelief],
  ['other', 'Altceva', ''],
];
const papers = (d: Data): string[] => PAPERS
  .filter(([value, , , show]) => has(d, 'papers', value) && (!show || show(d)))
  .map(([value, , attach]) => (value === 'other' ? d.otherPaper ?? '' : attach)).filter(Boolean);

const form: Form = {
  prepare: ['Buletinul', 'Actul terenului: contractul, certificatul de moștenitor etc.', 'Suprafața terenului în m²', 'Dacă terenul este în registrul agricol: volumul și poziția, dacă le știți'],
  fileName: (d) => `declaratie-teren-${d.owner_name || 'impozit'}`,
  defaults: () => ({ owner_idType: 'CI', proxy_idType: 'CI', signingDate: today() }),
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
          written('owner_id_type', (d) => ID_SHORT[d.owner_idType]),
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
      sections: [{ fields: [...address('owner', always, true), written('owner_village_or_sector', villageOrSector('owner'))] }],
    },
    {
      group: 'Împuternicitul', title: 'Cine este împuternicitul?', show: isRepresented,
      sections: [{ fields: [
        ...only(isRepresented, [
          { key: 'proxy_name', label: 'Numele și prenumele împuternicitului', req: true, pdf: 'proxy_name' },
          { key: 'proxy_cnp', label: 'CNP-ul împuternicitului', req: true, check: 'cnp', numeric: true, pdf: 'proxy_cnp' },
          { key: 'proxy_idType', label: 'Actul de identitate al împuternicitului', type: 'select', req: true, options: ID_TYPES },
          { key: 'proxy_idSeries', label: 'Seria', w: 2, pdf: 'proxy_id_series', hint: 'Dacă are' },
          { key: 'proxy_idNumber', label: 'Numărul', w: 4, req: true, pdf: 'proxy_id_number' },
          { key: 'proxy_phone', label: 'Telefonul împuternicitului', w: 3, check: 'phone', tel: true, pdf: 'proxy_phone' },
          { key: 'proxy_email', label: 'E-mailul împuternicitului', w: 3, check: 'email', pdf: 'proxy_email' },
        ]),
        underline('proxy_id_bi', 13.6, and(isRepresented, is('proxy_idType', 'BI'))),
        underline('proxy_id_ci', 13.4, and(isRepresented, is('proxy_idType', 'CI'))),
        underline('proxy_id_other', 13.9, and(isRepresented, is('proxy_idType', 'passport'))),
      ] }],
    },
    {
      group: 'Împuternicitul', title: 'Ce adresă are împuternicitul?', show: isRepresented,
      sections: [{ fields: [
        // The paper has a blank for the sector, but none for the village: it goes next to the town.
        ...address('proxy', isRepresented).map((f): Field => (f.key === 'proxy_sector' ? { ...f, pdf: 'proxy_sector' } : f.key === 'proxy_city' ? { ...f, pdf: undefined } : f)),
        written('proxy_city', (d) => (!isRepresented(d) ? undefined : inBucharest('proxy')(d) ? 'București' : joined([d.proxy_village, d.proxy_city]))),
      ] }],
    },
    ...PLOTS.flatMap(plotSteps),
    {
      group: 'Scutiri și acte', title: 'Aveți dreptul la o scutire sau la o reducere?',
      sections: [{ fields: [
        { key: 'relief', type: 'choice', label: 'La plata impozitului pe acest teren', req: true, options: [
          opt('none', 'Nu, sau nu știu'), opt('exemption', 'Da, la scutire'), opt('reduction', 'Da, la reducere')] },
        ...only(hasRelief, [
          { key: 'reliefShare', label: 'Cât (%)', w: 2, pdf: 'relief_share', hint: 'Ex.: 50%' },
          { key: 'reliefQuality', label: 'În ce calitate?', w: 4, req: true, pdf: 'relief_quality', hint: 'Motivul pentru care aveți acest drept, pe scurt' },
          { key: 'reliefDocuments', label: 'Cu ce acte dovediți?', req: true, pdf: 'relief_documents' },
        ]),
        underline('relief_exemption', 26.8, is('relief', 'exemption')),
        underline('relief_reduction', 28.2, is('relief', 'reduction')),
      ] }],
    },
    {
      group: 'Scutiri și acte', title: 'Ce acte depuneți cu declarația?', intro: 'Le trecem pe formular. Bifați doar ce depuneți.',
      sections: [{ fields: [
        { key: 'papers', type: 'multi', label: 'Actele', req: true, options: PAPERS.map(([value, label, , show]) => ({ ...opt(value, label), show })) },
        { key: 'otherPaper', label: 'Ce alt act?', req: true, show: (d) => has(d, 'papers', 'other') },
        ...[1, 2, 3, 4, 5, 6].map((n) => written(`paper${n}`, (d) => papers(d)[n - 1])),
      ] }],
    },
    {
      group: 'Gata', title: 'Descărcați declarația', final: true,
      sections: [{ title: 'Ultimele detalii', fields: [
        { key: 'emailOnly', type: 'choice', label: 'Vreți să primiți actele de la taxe locale doar prin e-mail?', req: true, show: isFilled('owner_email'),
          options: [opt('yes', 'Da, doar prin e-mail', 'email_only'), opt('no', 'Nu')] },
        { key: 'taxRole', label: 'Numărul de rol', w: 3, pdf: 'tax_role_number', hint: 'Dacă aveți deja unul la această primărie. Puteți lăsa gol.' },
        { key: 'signingDate', label: 'Data semnării', type: 'date', long: true, w: 3, req: true, pdf: 'signing_date' },
        written('signing_name', (d) => (isRepresented(d) ? d.proxy_name : d.owner_name)),
      ] }],
    },
  ],
  after: (d) => [
    'Tipăriți declarația și semnați-o jos, în dreapta. Variantele alese de dvs. sunt subliniate în text.',
    'Depuneți-o la biroul de taxe și impozite locale din localitatea în care se află terenul.',
    ...(d.plot1_how === 'acquired' ? ['Declarația se depune în 30 de zile de la data la care ați dobândit terenul.'] : []),
    'Rangul localității și zona au rămas goale în tabel. Dacă nu le știți, întrebați la ghișeu.',
    ...(PLOTS.some((n) => hasPlot(n)(d) && d[`plot${n}_inside`] === 'unknown') ? ['A rămas gol și dacă terenul este intravilan (I) sau extravilan (E). Scrie de obicei în actul terenului.'] : []),
    ...(inBucharest('plot1')(d) && String(d.plot1_sector) === '6' ? ['Sectorul 6 are pe site-ul taxelocale6.ro propria variantă a acestui formular, din 2026. Întrebați dacă o acceptă și pe aceasta: 021 413 77 90.'] : []),
  ],
  attachments: papers,
};

export default form;

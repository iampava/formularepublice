// Declaration of a plot of land for the local land tax, natural persons. National model 2016 ITL-003 (Anexa nr. 3).
// Source: https://ditl5.ro/persoane-fizice/formulare/ (1.Anexa_3-Declaratia-fiscala-pentru-stabilirea-impozitului-taxei-pe-teren-PF.pdf), with a blank header.
// The 30-day term and the list of papers come from https://taxelocale6.ro/impozite_taxe_primariesector6/persoane-fizice
// The paper has 5 rows for land; we offer 3. Printed words to choose from are underlined.

import { isAlwaysTrue, combineConditions, hasChosen, isInBucharest, showOnlyWhen, createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, Option, Step, When } from '@formulare/engine/types';
import { ID_TYPES, createAddressQuestions, getDateParts, hasAnswer, isFilled, joinParts, getToday, createUnderlineField, getVillageOrSector, createWrittenField } from './shared';

const isRepresented: When = (answers) => Boolean(answers.represented);
const ID_SHORT: Record<string, string> = { CI: 'CI', BI: 'BI', passport: 'PAȘAP.' };

const PLOTS = [1, 2, 3];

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

// ---- Papers

const hasRelief: When = (answers) => ['exemption', 'reduction'].includes(answers.relief);
const PAPERS: [value: string, label: string, attach: string, show?: When][] = [
  ['identity', 'Buletinul sau pașaportul', 'Copie după actul de identitate'],
  ['document', 'Actul terenului', 'Copie după actul terenului'],
  ['cadastre', 'Documentul cadastral', 'Copie după fișa bunului imobil'],
  ['mandate', 'Împuternicirea', 'Împuternicirea', isRepresented],
  ['relief', 'Actele pentru scutire sau reducere', 'Copie după actele pentru scutire sau reducere', hasRelief],
  ['other', 'Altceva', ''],
];

const form: Form = {
  prepare: ['Buletinul', 'Actul terenului: contractul, certificatul de moștenitor etc.', 'Suprafața terenului în m²', 'Dacă terenul este în registrul agricol: volumul și poziția, dacă le știți'],
  fileName: (answers) => `declaratie-teren-${answers.owner_name || 'impozit'}`,
  defaults: () => ({ owner_idType: 'CI', proxy_idType: 'CI', signingDate: getToday() }),
  unused: [
    'office_number', 'office_clerk', 'signature', // filled in by the tax office; signed by hand
    'owner_country', 'proxy_fax', // after the printed "ROMANIA /": only for addresses abroad
    'paper7', 'paper8', 'paper9', // more lines than we need
    ...PLOTS.flatMap((plotNumber) => [`row${plotNumber}_locality_rank`, `row${plotNumber}_zone`]), // set by the local council, most people don't know them
    ...[4, 5].flatMap((rowNumber) => [
      ...['since_day', 'since_month', 'since_year', 'document_number', 'document_day', 'document_month', 'document_year', 'city', 'village_or_sector', 'street', 'number',
        'register_type', 'register_volume', 'register_position', 'share', 'co_owners'].map((boxName) => `plot${rowNumber}_${boxName}`),
      ...['parcel', 'inside', 'locality_rank', 'zone', ...[...COMMON_USES, ...RARE_USES].flatMap((use) => use.areas.map(([column]) => `area_${column}`))].map((boxName) => `row${rowNumber}_${boxName}`),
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
          createWrittenField('owner_id_type', (answers) => ID_SHORT[answers.owner_idType]),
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
      sections: [{ fields: [...createAddressQuestions('owner', isAlwaysTrue, true), createWrittenField('owner_village_or_sector', getVillageOrSector('owner'))] }],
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
        createUnderlineField('proxy_id_bi', 13.6, combineConditions(isRepresented, hasAnswer('proxy_idType', 'BI'))),
        createUnderlineField('proxy_id_ci', 13.4, combineConditions(isRepresented, hasAnswer('proxy_idType', 'CI'))),
        createUnderlineField('proxy_id_other', 13.9, combineConditions(isRepresented, hasAnswer('proxy_idType', 'passport'))),
      ] }],
    },
    {
      group: 'Împuternicitul', title: 'Ce adresă are împuternicitul?', show: isRepresented,
      sections: [{ fields: [
        // The paper has a blank for the sector, but none for the village: it goes next to the town.
        ...createAddressQuestions('proxy', isRepresented).map((field): Field => (field.key === 'proxy_sector' ? { ...field, pdf: 'proxy_sector' } : field.key === 'proxy_city' ? { ...field, pdf: undefined } : field)),
        createWrittenField('proxy_city', (answers) => (!isRepresented(answers) ? undefined : isInBucharest('proxy')(answers) ? 'București' : joinParts([answers.proxy_village, answers.proxy_city]))),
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
        createUnderlineField('relief_exemption', 26.8, hasAnswer('relief', 'exemption')),
        createUnderlineField('relief_reduction', 28.2, hasAnswer('relief', 'reduction')),
      ] }],
    },
    {
      group: 'Scutiri și acte', title: 'Ce acte depuneți cu declarația?', intro: 'Le trecem pe formular. Bifați doar ce depuneți.',
      sections: [{ fields: [
        { key: 'papers', type: 'multi', label: 'Actele', req: true, options: PAPERS.map(([value, label, , show]) => ({ ...createOption(value, label), show })) },
        { key: 'otherPaper', label: 'Ce alt act?', req: true, show: (answers) => hasChosen(answers, 'papers', 'other') },
        ...[1, 2, 3, 4, 5, 6].map((paperNumber) => createWrittenField(`paper${paperNumber}`, (answers) => getPapers(answers)[paperNumber - 1])),
      ] }],
    },
    {
      group: 'Gata', title: 'Descărcați declarația', final: true,
      sections: [{ title: 'Ultimele detalii', fields: [
        { key: 'emailOnly', type: 'choice', label: 'Vreți să primiți actele de la taxe locale doar prin e-mail?', req: true, show: isFilled('owner_email'),
          options: [createOption('yes', 'Da, doar prin e-mail', 'email_only'), createOption('no', 'Nu')] },
        { key: 'taxRole', label: 'Numărul de rol', w: 3, pdf: 'tax_role_number', hint: 'Dacă aveți deja unul la această primărie. Puteți lăsa gol.' },
        { key: 'signingDate', label: 'Data semnării', type: 'date', long: true, w: 3, req: true, pdf: 'signing_date' },
        createWrittenField('signing_name', (answers) => (isRepresented(answers) ? answers.proxy_name : answers.owner_name)),
      ] }],
    },
  ],
  after: (answers) => [
    'Tipăriți declarația și semnați-o jos, în dreapta. Variantele alese de dvs. sunt subliniate în text.',
    'Depuneți-o la biroul de taxe și impozite locale din localitatea în care se află terenul.',
    ...(answers.plot1_how === 'acquired' ? ['Declarația se depune în 30 de zile de la data la care ați dobândit terenul.'] : []),
    'Rangul localității și zona au rămas goale în tabel. Dacă nu le știți, întrebați la ghișeu.',
    ...(PLOTS.some((plotNumber) => hasPlot(plotNumber)(answers) && answers[`plot${plotNumber}_inside`] === 'unknown') ? ['A rămas gol și dacă terenul este intravilan (I) sau extravilan (E). Scrie de obicei în actul terenului.'] : []),
    ...(isInBucharest('plot1')(answers) && String(answers.plot1_sector) === '6' ? ['Sectorul 6 are pe site-ul taxelocale6.ro propria variantă a acestui formular, din 2026. Întrebați dacă o acceptă și pe aceasta: 021 413 77 90.'] : []),
  ],
  attachments: getPapers,
};

export default form;

// ---- One plot: three screens

/**
 * Creates the condition for a plot to be asked: every plot before it says there is one more.
 */
function hasPlot(
  /** The number of the plot, from 1. */
  plotNumber: number,
): When {
  return (answers) => PLOTS.slice(0, plotNumber - 1).every((earlierPlot) => Boolean(answers[`plot${earlierPlot}_more`]));
}

/**
 * Creates the screens that ask about one plot.
 */
function createPlotSteps(
  /** The number of the plot, from 1. */
  plotNumber: number,
): Step[] {
  // The answers about one plot, under short names.
  const getKey = (name: string) => `plot${plotNumber}_${name}`;
  const isShown = hasPlot(plotNumber);
  const isAcquired = combineConditions(isShown, hasAnswer(getKey('how'), 'acquired'));
  const isShared = combineConditions(isAcquired, hasAnswer(getKey('ownership'), 'shared'));
  const hasRegister = combineConditions(isShown, (answers) => Boolean(answers[getKey('register')]));
  const group = plotNumber === 1 ? 'Terenul' : plotNumber === 2 ? 'Al doilea teren' : 'Al treilea teren';
  const getTitle = (first: string, later: string) => (plotNumber === 1 ? first : later);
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
          { key: getKey('documentDate'), label: 'Data actului', type: 'date', w: 3, req: true, hint: 'De exemplu, a contractului sau a certificatului de moștenitor', fills: (documentDate) => ({ [getKey('since')]: documentDate }) },
          { key: getKey('documentNumber'), label: 'Numărul actului', w: 3, req: true, pdf: getKey('document_number') },
          { key: getKey('since'), label: 'De când aveți terenul?', type: 'date', w: 3, req: true, hint: 'Schimbați data doar dacă nu este cea din act.' },
        ]) },
        { fields: [
          { key: getKey('ownership'), type: 'choice', label: 'Mai are și alți proprietari?', req: true, show: isAcquired, options: [
            createOption('sole', 'Nu, este doar al meu'), createOption('shared', 'Da', undefined, 'De exemplu, soțul sau soția, ori ceilalți moștenitori')] },
          { key: getKey('shareText'), label: 'Partea dvs.', w: 2, show: isShared, hint: 'Ex.: 1/2. Lăsați gol dacă actul nu o spune.' },
          { key: getKey('coOwners'), label: 'Numele celorlalți proprietari', w: 4, req: true, show: isShared, pdf: getKey('co_owners') },
          createWrittenField(getKey('share'), (answers) => (isShared(answers) ? answers[getKey('shareText')] : isAcquired(answers) && answers[getKey('ownership')] === 'sole' ? '1/1' : undefined)),
          createUnderlineField(getKey('acquired'), 31.6, isAcquired),
          createUnderlineField(getKey('rented'), 30, combineConditions(isShown, hasAnswer(getKey('how'), 'rented'))),
          createUnderlineField(getKey('concession'), 42.5, combineConditions(isShown, hasAnswer(getKey('how'), 'concession'))),
          createUnderlineField(getKey('administration'), 87.3, combineConditions(isShown, hasAnswer(getKey('how'), 'administration'))),
          createUnderlineField(getKey('use'), 74, combineConditions(isShown, hasAnswer(getKey('how'), 'use'))),
          ...createPlotDateFields(getKey('since'), getKey('since'), isShown),
          ...createPlotDateFields(getKey('document'), getKey('documentDate'), isShown),
        ] },
      ],
    },
    {
      group, show: isShown, title: getTitle('Unde este terenul?', `${group}: unde este?`),
      intro: plotNumber === 1 ? undefined : 'Tot în localitatea primului teren.',
      sections: [
        { fields: showOnlyWhen(isShown, [
          ...(plotNumber === 1 ? [
            { key: 'plot1_isHome', type: 'quick', label: 'Este la adresa mea', show: isFilled('owner_city'),
              set: (answers: Data) => ({
                plot1_city: isInBucharest('owner')(answers) ? 'București' : answers.owner_city, plot1_sector: answers.owner_sector ?? '', plot1_village: answers.owner_village ?? '',
                plot1_street: answers.owner_street ?? '', plot1_number: answers.owner_number ?? '',
              }) },
            { key: 'plot1_city', label: 'Localitatea', w: 3, req: true, pdf: 'plot1_city', hint: 'Municipiul, orașul sau comuna' },
            { key: 'plot1_sector', label: 'Sectorul', w: 3, req: true, check: 'sector', numeric: true, show: isInBucharest('plot1') },
          ] satisfies Field[] : [createWrittenField(getKey('city'), (answers) => (isShown(answers) ? answers.plot1_city : undefined))]),
          { key: getKey('village'), label: 'Satul', w: 3, hint: 'Doar la comune', show: (answers) => isFilled('plot1_city')(answers) && !isInBucharest('plot1')(answers) },
          { key: getKey('street'), label: 'Strada', w: 4, pdf: getKey('street'), hint: 'Dacă are' },
          { key: getKey('number'), label: 'Nr.', w: 2, pdf: getKey('number') },
          { key: getKey('parcel'), label: 'Parcela', hint: 'Dacă terenul nu are stradă și număr. Ex.: tarla 12, parcela 34', show: (answers) => !isFilled(getKey('street'))(answers) },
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
          createWrittenField(getKey('village_or_sector'), (answers) => (isShown(answers) ? getPlotSector(answers) ?? (isInBucharest('plot1')(answers) ? undefined : answers[getKey('village')]) : undefined)),
          createWrittenField(getKey('register_from'), (answers) => (hasRegister(answers) ? getLastYearDigits(answers[getKey('registerFrom')]) : undefined)),
          createWrittenField(getKey('register_to'), (answers) => (hasRegister(answers) ? getLastYearDigits(answers[getKey('registerTo')]) : undefined)),
          createWrittenField(`row${plotNumber}_parcel`, (answers) => {
            if (!isShown(answers)) return undefined;
            if (!isFilled(getKey('street'))(answers)) return answers[getKey('parcel')] || answers[getKey('village')] || answers.plot1_city;
            return joinParts([answers[getKey('street')], answers[getKey('number')] && `nr. ${answers[getKey('number')]}`], ' ');
          }),
          createWrittenField(`row${plotNumber}_inside`, (answers) => (isShown(answers) && ['I', 'E'].includes(answers[getKey('inside')]) ? answers[getKey('inside')] : undefined)),
        ] },
      ],
    },
    {
      group, show: isShown, title: getTitle('La ce este folosit terenul?', `${group}: la ce este folosit?`),
      sections: [
        { fields: showOnlyWhen(isShown, [
          { key: getKey('uses'), type: 'multi', label: 'Bifați tot ce se potrivește', req: true, options: [
            ...COMMON_USES.map(createUseOption), createOption('other', 'Altceva', undefined, 'Ape, drumuri sau teren neproductiv')] },
          { key: getKey('rareUses'), type: 'multi', label: 'Ce anume?', req: true, options: RARE_USES.map(createUseOption), show: (answers) => hasChosen(answers, getKey('uses'), 'other') },
        ]) },
        { title: 'Ce suprafață are?', fields: [
          ...showOnlyWhen(combineConditions(isShown, (answers) => Boolean(answers[getKey('uses')]?.length)), [
            { key: getKey('unitNote'), type: 'note', label: '1 ar = 100 m². 1 hectar = 10.000 m².' },
            ...createAreaFields(plotNumber),
          ]),
          ...(plotNumber < PLOTS.length ? showOnlyWhen(isShown, [{ key: getKey('more'), type: 'check', label: 'Mai am de declarat un teren în aceeași localitate', hint: 'Pentru terenuri din altă localitate, completați o declarație separată.' }]) : []),
        ] },
      ],
    },
  ];
}

/**
 * Creates the fields that write a date of a plot into the printed "..... / ..... 20...." blanks.
 */
function createPlotDateFields(
  /** The prefix of the PDF boxes, such as `plot1_since`. */
  pdf: string,
  /** The key of the date question. */
  answerKey: string,
  /** When the date is written. */
  applies: When,
): Field[] {
  const getPart = (get: (dateParts: { day: string; month: string; year: string }) => string | undefined) => (answers: Data) => {
    const parts = applies(answers) ? getDateParts(answers[answerKey]) : undefined;
    return parts && get(parts);
  };
  // "20" is printed. For earlier years it is struck through and the whole year is written.
  const isPrinted = (year: string) => year.startsWith('20');
  return [
    createWrittenField(`${pdf}_day`, getPart((dateParts) => dateParts.day)), createWrittenField(`${pdf}_month`, getPart((dateParts) => dateParts.month)),
    createWrittenField(`${pdf}_year`, getPart((dateParts) => (isPrinted(dateParts.year) ? dateParts.year.slice(2) : undefined))),
    createWrittenField(`${pdf}_strike`, getPart((dateParts) => (isPrinted(dateParts.year) ? undefined : '—'))),
    createWrittenField(`${pdf}_full_year`, getPart((dateParts) => (isPrinted(dateParts.year) ? undefined : dateParts.year))),
  ];
}

/**
 * Gets the sector of the first plot. All plots of one declaration belong to the same tax office, so town and sector are asked once.
 */
function getPlotSector(
  /** The user's answers. */
  answers: Data,
) {
  return isInBucharest('plot1')(answers) && answers.plot1_sector ? `Sector ${answers.plot1_sector}` : undefined;
}

/**
 * Gets the last two digits of a four-digit year, or the text as it was typed otherwise.
 */
function getLastYearDigits(
  /** The year as typed. */
  year: string | undefined,
) {
  return /^\d{4}$/.test(year ?? '') ? year!.slice(2) : year;
}

// ---- Helpers for what the land is used for

/**
 * Creates the option for a use of the land.
 */
function createUseOption(
  /** The use, with its label and hint. */
  { value, label, hint }: Use,
): Option {
  return createOption(value, label, undefined, hint);
}

/**
 * Creates the condition for a plot to be used for something: rare uses are behind "other".
 */
function isPlotUsedFor(
  /** The number of the plot, from 1. */
  plotNumber: number,
  /** The use to look for. */
  use: Use,
): When {
  return (answers) =>
    (RARE_USES.includes(use) ? hasChosen(answers, `plot${plotNumber}_uses`, 'other') && hasChosen(answers, `plot${plotNumber}_rareUses`, use.value) : hasChosen(answers, `plot${plotNumber}_uses`, use.value));
}

/**
 * Creates the area questions of a plot, one per column of the table, each shown for its use.
 */
function createAreaFields(
  /** The number of the plot, from 1. */
  plotNumber: number,
): Field[] {
  return [...COMMON_USES, ...RARE_USES].flatMap((use) => use.areas.map(([column, label], columnIndex): Field => ({
    key: `plot${plotNumber}_area_${column}`, label, w: use.areas.length > 1 ? 3 : 6, check: 'number', numeric: true, pdf: `row${plotNumber}_area_${column}`, show: isPlotUsedFor(plotNumber, use),
    // With two columns for the same use, one of them is enough.
    req: use.areas.length === 1 || (columnIndex === 0 && ((answers) => !isFilled(`plot${plotNumber}_area_${use.areas[1][0]}`)(answers))),
  })));
}

// ---- Helpers for the papers

/**
 * Gets the papers the user attaches, as they are written on the form.
 */
function getPapers(
  /** The user's answers. */
  answers: Data,
): string[] {
  return PAPERS
    .filter(([value, , , show]) => hasChosen(answers, 'papers', value) && (!show || show(answers)))
    .map(([value, , attach]) => (value === 'other' ? answers.otherPaper ?? '' : attach)).filter(Boolean);
}

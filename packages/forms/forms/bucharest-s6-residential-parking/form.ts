// Bucharest, Sector 6: declaration for the yearly tax on a residential parking space, natural persons, version 2026.
// Source: https://taxelocale6.ro/impozite_taxe_primariesector6/formular-tip ("Declaratie parcare PF - vr 2026.pdf").
// The list of papers and the ways to submit come from .../persoane-fizice on the same site.

import { getLabelledAnswer, getText } from '@formulare/engine/answers';
import { getDateParts, getToday } from '@formulare/engine/dates';
import { ID_TYPES, isAlwaysTrue, has, is, isFilled, isInBucharest, showOnlyWhen, createOption } from '@formulare/engine/kit';
import { joinFullName, joinParts } from '@formulare/engine/text';
import type { Data, Field, Form, When } from '@formulare/engine/types';
import { createWrittenPlaceField } from '../../shared/written-places';

const ID_SHORT: Record<string, string> = { CI: 'CI', BI: 'BI', passport: 'PAȘAP.' };
const isOwnCar = is('carMode', 'owned');
const isOthersCar: When = (d) => ['leased', 'borrowed'].includes(getText(d, 'carMode') ?? '');

const PAPERS: [value: string, label: string, hint: string | undefined, attach: string, show?: When][] = [
  ['identity', 'Buletinul sau pașaportul', undefined, 'Actul de identitate'],
  ['contract', 'Contractul pentru locul de parcare', 'Încheiat cu Administrația Comercială Sector 6', 'Contractul pentru locul de parcare'],
  ['registration', 'Talonul mașinii', 'Certificatul de înmatriculare', 'Certificatul de înmatriculare'],
  ['loan', 'Contractul de comodat', undefined, 'Contractul de comodat', is('carMode', 'borrowed')],
  ['mandate', 'Împuternicirea', 'Dacă declarația este depusă de altcineva în numele dvs.', 'Împuternicirea'],
  ['other', 'Altceva', undefined, ''],
];
const getPapers = (d: Data): string[] => PAPERS
  .filter(([value, , , , show]) => has(d, 'papers', value) && (!show || show(d)))
  .map(([value, , , attach]) => (value === 'other' ? getText(d, 'otherPaper') ?? '' : attach)).filter(Boolean);

const getFullName = (d: Data) => joinFullName(getText(d, 'lastName'), getText(d, 'firstName'));

const form: Form = {
  prepare: ['Buletinul', 'Contractul pentru locul de parcare, încheiat cu Administrația Comercială Sector 6', 'Talonul mașinii'],
  fileName: (d) => `declaratie-parcare-sector-6-${getFullName(d) || 'resedinta'}`,
  defaults: () => ({ idType: 'CI', signingDate: getToday() }),
  unused: ['office_number', 'office_date', 'home_street_continued', 'signature'], // filled in by the office; a second line for the street; signed by hand
  steps: [
    {
      group: 'Datele dvs.', title: 'Cine sunteți?', intro: 'Datele persoanei care are contractul pentru locul de parcare.',
      sections: [{ fields: [
        { key: 'lastName', label: 'Numele', w: 3, req: true, pdf: 'last_name', auto: 'family-name' },
        { key: 'firstName', label: 'Prenumele', w: 3, req: true, pdf: 'first_name', auto: 'given-name' },
        { key: 'cnp', label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: 'cnp' },
        { key: 'idType', label: 'Actul de identitate', type: 'select', req: true, options: ID_TYPES },
        createWrittenPlaceField('id_type', (d) => ID_SHORT[getText(d, 'idType') ?? ''] ?? null),
        { key: 'idSeries', label: 'Seria', w: 2, pdf: 'id_series', hint: 'Dacă are' },
        { key: 'idNumber', label: 'Numărul', w: 4, req: true, pdf: 'id_number' },
        { key: 'phone', label: 'Telefon', w: 3, check: 'phone', tel: true, auto: 'tel', pdf: 'phone' },
        { key: 'email', label: 'E-mail', w: 3, check: 'email', auto: 'email', pdf: 'email' },
      ] }],
    },
    {
      group: 'Datele dvs.', title: 'Unde locuiți?', intro: 'Adresa din buletin.',
      sections: [{ fields: [
        { key: 'inSector6', type: 'quick', label: 'Locuiesc în Sectorul 6', set: () => ({ home_city: 'București', home_sector: '6' }) },
        { key: 'home_city', label: 'Localitatea', w: 4, req: true, pdf: 'home_city' },
        { key: 'home_sector', label: 'Sectorul', w: 2, req: true, check: 'sector', numeric: true, pdf: 'home_sector', show: isInBucharest('home') },
        { key: 'home_street', label: 'Strada', w: 4, req: isInBucharest('home'), pdf: 'home_street', auto: 'address-line1' },
        { key: 'home_number', label: 'Nr.', w: 2, pdf: 'home_number' },
        { key: 'home_building', label: 'Bloc', w: 3, pdf: 'home_building' },
        { key: 'home_entrance', label: 'Scara', w: 3, pdf: 'home_entrance' },
        { key: 'home_floor', label: 'Etaj', w: 3, pdf: 'home_floor' },
        { key: 'home_apartment', label: 'Apart.', w: 3, pdf: 'home_apartment' },
        { key: 'home_postcode', label: 'Cod poștal', w: 3, numeric: true, pdf: 'home_postcode', auto: 'postal-code' },
      ] }],
    },
    {
      group: 'Parcarea', title: 'Ce loc de parcare aveți?', intro: 'Găsiți datele în contractul pentru locul de parcare.',
      sections: [{ fields: [
        { key: 'spaceIsHome', type: 'quick', label: 'Este la blocul meu', show: isFilled('home_street'), set: (d) => ({
          spaceAddress: joinParts([joinParts([getText(d, 'home_street'), getLabelledAnswer(d, 'home_number', 'nr.')], ' '), getLabelledAnswer(d, 'home_building', 'bl.')]) }) },
        { key: 'spaceAddress', label: 'Unde este?', req: true, pdf: 'space_address', hint: 'Strada, numărul și blocul' },
        { key: 'spaceLot', label: 'Numărul parcajului', w: 3, pdf: 'space_lot' },
        { key: 'spaceNumber', label: 'Numărul locului', w: 3, req: true, pdf: 'space_number' },
        { key: 'spaceMonths', label: 'Pentru câte luni?', w: 3, req: true, check: 'number', numeric: true, pdf: 'space_months', hint: 'Ex.: 12' },
      ] }],
    },
    {
      group: 'Parcarea', title: 'Ce mașină parcați?', intro: 'Găsiți datele în talon.',
      sections: [
        { fields: [
          { key: 'carPlate', label: 'Numărul de înmatriculare', w: 3, req: true, pdf: 'car_plate', hint: 'Ex.: B 123 ABC' },
          { key: 'carMake', label: 'Marca', w: 3, req: true, pdf: 'car_make', hint: 'Ex.: Dacia Logan' },
          { key: 'carChassis', label: 'Seria de caroserie', req: true, pdf: 'car_chassis', hint: 'Se mai numește serie de șasiu sau VIN. De obicei are 17 caractere.' },
          { key: 'carMode', type: 'choice', label: 'A cui este mașina?', req: true, options: [
            createOption('owned', 'A mea', 'car_owned'),
            createOption('leased', 'În leasing', 'car_leased'),
            createOption('borrowed', 'A altcuiva', 'car_borrowed', 'O folosesc cu contract de comodat (împrumut)')] },
        ] },
        { title: 'Proprietarul mașinii', fields: [
          ...showOnlyWhen(isOthersCar, [
            { key: 'carOwnerName', label: 'Numele proprietarului', req: true, hint: 'Persoana sau firma, de exemplu firma de leasing' },
            { key: 'carOwnerCode', label: 'CNP-ul sau CUI-ul proprietarului', req: true, hint: 'CNP pentru o persoană, CUI pentru o firmă' },
          ]),
          createWrittenPlaceField('car_owner_name', (d) => (isOwnCar(d) ? getFullName(d) : isOthersCar(d) ? getText(d, 'carOwnerName') : null)),
          createWrittenPlaceField('car_owner_code', (d) => (isOwnCar(d) ? getText(d, 'cnp') : isOthersCar(d) ? getText(d, 'carOwnerCode') : null)),
        ] },
      ],
    },
    {
      group: 'Actele', title: 'Ce acte depuneți cu declarația?', intro: 'Le trecem pe formular. Bifați doar ce depuneți.',
      sections: [{ fields: [
        { key: 'papers', type: 'multi', label: 'Actele', req: true, options: PAPERS.map(([value, label, hint, , show]) => ({ ...createOption(value, label, undefined, hint), show })) },
        { key: 'otherPaper', label: 'Ce alt act?', req: true, show: (d) => has(d, 'papers', 'other') },
        { key: 'papersNote', type: 'note', label: 'Contractul de parcare și talonul le poate obține și DGITL Sector 6, dar atunci răspunsul poate dura mai mult.' },
        ...[1, 2, 3, 4, 5, 6].map((n): Field => createWrittenPlaceField(`paper${n}`, (d) => getPapers(d).at(n - 1) ?? null)),
      ] }],
    },
    {
      group: 'Gata', title: 'Descărcați declarația', final: true,
      sections: [{ title: 'Ultimele detalii', fields: [
        { key: 'electronicOnly', type: 'choice', label: 'Vreți să primiți actele de la taxe locale doar prin e-mail sau pe platforma online?', req: true,
          options: [createOption('yes', 'Da, doar așa', 'electronic_only'), createOption('no', 'Nu')] },
        { key: 'signingDate', label: 'Data semnării', type: 'date', req: true, show: isAlwaysTrue },
        createWrittenPlaceField('signing_day', (d) => getDateParts(getText(d, 'signingDate'))?.day ?? null),
        createWrittenPlaceField('signing_month', (d) => getDateParts(getText(d, 'signingDate'))?.month ?? null),
        createWrittenPlaceField('signing_year', (d) => getDateParts(getText(d, 'signingDate'))?.year.slice(2) ?? null),
        createWrittenPlaceField('signing_name', getFullName),
      ] }],
    },
  ],
  after: () => [
    'Tipăriți declarația și semnați-o de două ori: lângă numele dvs. și jos, la „Semnătură a), b), c)”.',
    'DGITL Sector 6 cere ca persoanele fizice să depună declarațiile online (Conectx, Avansis Online, ROePAS sau aplicația eSector6) ori prin poștă. Adresele sunt pe taxelocale6.ro, la „Persoane fizice”.',
    'Pentru întrebări: 021 413 77 90 sau asistenta@taxelocale6.ro.',
  ],
  attachments: getPapers,
};

export default form;

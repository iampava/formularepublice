// Constanța: declaration of how many people live at an address, for the local waste collection tax.
// Source: https://www.spit-ct.ro/documente-declarare-persoane-fizice/ (Declaratie-de-impunere-taxa-de-salubrizare_2026.pdf),
// which also lists the papers to bring. Only section A (households) is filled in; section B is for businesses and stays blank.

import { createAddressFields, isAlwaysTrue, mirrorFieldsFrom, showOnlyWhen, createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, When } from '@formulare/engine/types';
import { requireValue } from '@formulare/engine/required';

const ROWS = 4; // in the printed table

const isRepresented: When = (d) => Boolean(d.represented);
const livesElsewhere: When = (d) => d.sameAddress === 'no';
const isInhabited: When = (d) => Boolean(d.count) && d.count !== '0';

/** An answer that is only written on paper, never asked. */
const createWrittenField = (key: string, label: string, pdf: string, get: (data: Data) => string | null): Field =>
  ({ key, label, pdf, derive: { when: isAlwaysTrue, get } });

const CAPACITIES: Record<string, string> = { owner: 'Proprietar', coowner: 'Coproprietar', tenant: 'Chiriaș' };
const getCapacity = (d: Data): string | null => CAPACITIES[d.capacity] ?? (d.capacity === 'other' ? d.capacityOther : null);

/** People in the table besides the taxpayer. Unknown until both questions are answered. */
const countOthers = (d: Data): number =>
  (isInhabited(d) && d.livesThere ? (d.count === 'more' ? ROWS : Number(d.count)) - (d.livesThere === 'yes' ? 1 : 0) : 0);

/** What goes in a row of the table. The taxpayer comes first, if they live there. */
const getPerson = (d: Data, row: number): { name?: string; cnp?: string; relation?: string | null } | null => {
  const self = isInhabited(d) && d.livesThere === 'yes';
  if (self && row === 1) return { name: d.name, cnp: d.cnp, relation: getCapacity(d) };
  const n = self ? row - 1 : row;
  return n <= countOthers(d) ? { name: d[`person${n}_name`], cnp: d[`person${n}_cnp`], relation: d[`person${n}_relation`] } : null;
};
const createTableRow = (row: number): Field[] => [
  createWrittenField(`row${row}_index`, 'Nr. crt.', `person${row}_index`, (d) => (getPerson(d, row)?.name ? String(row) : null)),
  createWrittenField(`row${row}_name`, 'Nume și prenume', `person${row}_name`, (d) => getPerson(d, row)?.name ?? null),
  createWrittenField(`row${row}_cnp`, 'CNP', `person${row}_cnp`, (d) => getPerson(d, row)?.cnp ?? null),
  createWrittenField(`row${row}_relation`, 'Calitatea față de proprietar', `person${row}_relation`, (d) => getPerson(d, row)?.relation ?? null),
];
const createOtherPersonFields = (n: number): Field[] => showOnlyWhen((d) => n <= countOthers(d), [
  { key: `person${n}_heading`, type: 'heading', label: `Persoana ${n}`, show: (d) => countOthers(d) > 1 },
  { key: `person${n}_name`, label: 'Numele și prenumele', req: true },
  { key: `person${n}_cnp`, label: 'CNP', w: 3, req: true, check: 'cnp', numeric: true },
  { key: `person${n}_relation`, label: 'Ce este pentru proprietar?', w: 3, req: true, hint: 'Ex.: soție, fiu, chiriaș',
    suggest: ['Soț', 'Soție', 'Fiu', 'Fiică', 'Mamă', 'Tată', 'Rudă', 'Chiriaș', 'Coproprietar', 'Proprietar'] },
]);

const PARTS = ['street', 'number', 'building', 'entrance', 'floor', 'apartment'] as const;
/** Street to apartment, in the order of the paper. */
const createAddressQuestions = (who: string, autofill = false): Field[] => {
  const getPlaceKey = (part: string) => `${who}_${part}`;
  const fields: Field[] = [
    ...createAddressFields(who, Object.fromEntries(PARTS.filter((p) => p !== 'floor').map((p) => [p, getPlaceKey(p)])), autofill),
    { key: getPlaceKey('floor'), label: 'Etaj', w: 2, pdf: getPlaceKey('floor') },
  ];
  return PARTS.map((part) => requireValue(fields.find((f) => f.key === getPlaceKey(part)), `the ${part} of the address`));
};

const getToday = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};

const form: Form = {
  prepare: ['Buletinul', 'Numele și CNP-ul fiecărei persoane care locuiește acolo, inclusiv ale copiilor'],
  fileName: (d) => `taxa-salubrizare-${d.name || 'declaratie'}`,
  defaults: () => ({}),
  unused: [
    'declarant_company_id', // tax number, for companies
    'signature', // by hand
  ],
  steps: [
    {
      group: 'Locuința', title: 'Pentru ce locuință declarați?',
      intro: 'Doar locuințe din municipiul Constanța. Dacă aveți mai multe, completați câte o declarație pentru fiecare.',
      sections: [
        { fields: [
          ...createAddressQuestions('property'),
          { key: 'sameAddress', type: 'choice', label: 'Aceasta este și adresa din buletinul dvs.?', req: true, options: [createOption('yes', 'Da'), createOption('no', 'Nu')] },
        ] },
        { title: 'Adresa din buletin', fields: [
          { key: 'domicile_city', label: 'Localitatea', req: true, pdf: 'domicile_city', show: livesElsewhere, hint: 'Dacă nu este în județul Constanța, scrieți și județul.',
            derive: { when: (d) => !livesElsewhere(d), get: (d) => (d.sameAddress === 'yes' ? 'Constanța' : null) } },
          ...showOnlyWhen(livesElsewhere, mirrorFieldsFrom((d) => d.sameAddress === 'yes', 'property', /^domicile/, createAddressQuestions('domicile', true)))
            .map((f): Field => (f.key === 'domicile_street' ? { ...f, req: false, hint: 'Lăsați gol dacă localitatea nu are străzi.' } : f)),
        ] },
      ],
    },
    {
      group: 'Datele dvs.', title: 'Cine sunteți?',
      sections: [
        { fields: [
          { key: 'name', label: 'Numele și prenumele', req: true, pdf: 'declarant_name', auto: 'name', hint: 'Ca în buletin' },
          { key: 'cnp', label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: 'declarant_cnp' },
          { key: 'phone', label: 'Telefon', w: 3, check: 'phone', tel: true, auto: 'tel', pdf: 'phone' },
          { key: 'email', label: 'E-mail', w: 3, check: 'email', auto: 'email', pdf: 'email' },
          { key: 'capacity', type: 'choice', label: 'Ce sunteți pentru această locuință?', req: true, options: [
            createOption('owner', 'Proprietar'), createOption('coowner', 'Coproprietar'), createOption('tenant', 'Chiriaș'), createOption('other', 'Altceva')] },
          { key: 'capacityOther', label: 'Ce anume?', req: true, show: (d) => d.capacity === 'other', hint: 'Ex.: uzufructuar, moștenitor' },
          createWrittenField('capacityLine', 'În calitate de', 'capacity', getCapacity),
        ] },
        { fields: [
          { key: 'represented', type: 'check', label: 'Completez pentru altcineva, ca împuternicit', hint: 'Scrieți peste tot datele persoanei pentru care completați. De la dvs. avem nevoie doar de nume.' },
          { key: 'representativeName', label: 'Numele și prenumele împuternicitului', req: true, show: isRepresented, pdf: 'representative_name' },
        ] },
      ],
    },
    {
      group: 'Datele dvs.', title: 'Ce scrie pe buletin?',
      sections: [{ fields: [
        { key: 'idSeries', label: 'Seria', w: 2, req: true, pdf: 'id_series', hint: 'Ex.: KZ' },
        { key: 'idNumber', label: 'Numărul', w: 4, req: true, pdf: 'id_number', hint: 'Ex.: 123456' },
        { key: 'idIssuedBy', label: 'Emis de', w: 3, req: true, pdf: 'id_issued_by', hint: 'Ex.: SPCLEP Constanța' },
        { key: 'idIssuedOn', label: 'Data emiterii', type: 'date', long: true, w: 3, req: true, pdf: 'id_issued_on', hint: 'Prima dată de la „Valabilitate”' },
      ] }],
    },
    {
      group: 'Persoanele', title: 'Câte persoane locuiesc acolo?',
      sections: [{ fields: [
        { key: 'count', type: 'choice', label: 'Câte sunt în total?', req: true, hint: 'Cu tot cu dvs., dacă locuiți acolo, și cu tot cu copiii.',
          options: [...['1', '2', '3', '4'].map((n) => createOption(n, n)), createOption('more', 'Mai multe'), createOption('0', 'Niciuna')] },
        { key: 'exactCount', label: 'Câte?', w: 3, req: true, check: 'amount', numeric: true, show: (d) => d.count === 'more' },
        createWrittenField('countLine', 'Declar ... persoane', 'person_count', (d) => (d.count === 'more' ? d.exactCount : d.count)),
        { key: 'livesThere', type: 'choice', label: 'Locuiți și dvs. acolo?', req: true, show: isInhabited, options: [createOption('yes', 'Da'), createOption('no', 'Nu')] },
        { key: 'since', label: 'De la ce dată este valabil acest număr?', type: 'date', long: true, req: true, pdf: 'since', hint: 'De exemplu, data mutării sau ziua în care s-a schimbat numărul de persoane.' },
      ] }],
    },
    {
      group: 'Persoanele', title: 'Cine mai locuiește acolo?', show: (d) => countOthers(d) > 0,
      sections: [
        { fields: [{ key: 'tableIsFull', type: 'note', label: 'Tabelul de pe formular are loc doar pentru 4 persoane. Completați aici cât încape, iar pe celelalte le adăugați pe o foaie separată.', show: (d) => d.count === 'more' }] },
        ...[1, 2, 3, 4].map((n) => ({ fields: createOtherPersonFields(n) })),
        { fields: [1, 2, 3, 4].flatMap(createTableRow) },
      ],
    },
    {
      group: 'Gata', title: 'Descărcați declarația', final: true,
      sections: [{ title: 'Ultimul detaliu', fields: [
        { key: 'signingToday', type: 'quick', label: 'Semnez astăzi', set: () => ({ signingDate: getToday() }) },
        { key: 'signingDate', label: 'Data semnării', type: 'date', long: true, req: true, pdf: 'signing_date' },
        createWrittenField('signerName', 'Numele semnatarului', 'signer_name', (d) => (isRepresented(d) ? d.representativeName : d.name)),
      ] }],
    },
  ],
  after: (d) => [
    'Tipăriți declarația și semnați-o jos, în stânga.',
    ...(d.count === 'more' ? ['Scrieți pe o foaie separată numele, CNP-ul și legătura cu proprietarul pentru persoanele care nu au încăput în tabel.'] : []),
    'Depuneți-o la Serviciul Public de Impozite și Taxe (SPIT) Constanța, împreună cu documentele de mai jos.',
    'Lăsați goală partea B. Este pentru firme.',
  ],
  attachments: (d) => [
    'Cărțile de identitate',
    'Certificatele de naștere, unde este cazul',
    ...(isRepresented(d) ? ['Împuternicirea și cartea de identitate a împuternicitului'] : []),
    'Dacă declarați mai puține persoane decât înainte: o dovadă, de exemplu adeverința asociației de proprietari cu persoanele care locuiesc efectiv acolo, contractul de închiriere înregistrat, dovada că taxa se plătește în altă localitate sau certificatul de deces',
    'Pentru documentele într-o limbă străină: traducerea certificată în română',
  ],
};

export default form;

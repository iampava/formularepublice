// ANAF form 230: direct up to 3.5% of the yearly tax on salaries to an NGO or a religious unit.
// `pdf` names refer to layout.json. Page 1 is the request, page 2 its annex (only used for a second organisation).
//
// template.pdf is the first two pages of static.anaf.ro/static/10/Anaf/formulare/230_OPANAF_103_2025.pdf (the other
// five are instructions). ANAF draws the letter boxes for the year and tax IDs as form inputs, which the app removes,
// so those five drawings were moved into the page itself. It renders identically to the original.

import { getFlag, getLabelledAnswer, getList, getText } from '@formulare/engine/answers';
import { createAddressFields, isAlwaysTrue, has, isInBucharest, showOnlyWhen, createOption, createWrittenField } from '@formulare/engine/kit';
import type { Data, Field, Form, TextSpot, When } from '@formulare/engine/types';
import layout from './layout.json';
import { requireValue } from '@formulare/engine/required';

// ---- When things apply

const hasScholarship: When = (d) => has(d, 'special', 'scholarship');
const isSplit: When = (d) => has(d, 'special', 'split');
const hasProxy: When = (d) => has(d, 'special', 'proxy');
const usesNif: When = (d) => has(d, 'special', 'nif');
/** Everyone supports an organisation, except people who only want a scholarship refunded. */
const hasOrg: When = (d) => getList(d, 'special').length > 0 && (!hasScholarship(d) || isSplit(d) || d.alsoOrg === 'yes');
const isSingle: When = (d) => hasOrg(d) && !isSplit(d);

/** A box on paper that is ticked because of an earlier answer. */
const createTickedField = (key: string, label: string, box: string, when: When): Field =>
  ({ key, label, type: 'choice', options: [createOption('yes', 'Da', box)], derive: { when: isAlwaysTrue, get: (d) => (when(d) ? 'yes' : null) } });

// ---- Year

const thisYear = new Date().getFullYear();
const createYearOption = (year: number) => createOption(String(year), String(year), undefined, `Se depune până la 25 mai ${year + 1} inclusiv.`);

// ---- Organisations

/** "RO 123456" -> "123456" */
const getBareTaxId = (v: string | null) => (v ?? '').replace(/^\s*RO/i, '').replace(/\s/g, '');

const createOrganisationFields = (k: 'org' | 'org2', when: When): Field[] => [
  ...showOnlyWhen(when, [
    { key: `${k}Name`, label: 'Numele organizației', req: true, pdf: `${k}Name`, hint: 'Numele complet, cum apare în acte.' },
    { key: `${k}TaxIdInput`, label: 'Codul fiscal (CIF)', req: true, numeric: true },
    { key: `${k}Iban`, label: 'Contul bancar (IBAN)', req: true, check: 'iban', pdf: `${k}Iban` },
    // Shown once the user has moved on to the IBAN, so that it doesn't flash while typing.
    { key: `${k}TaxIdWarning`, type: 'note', label: 'Codul fiscal nu pare corect. Verificați cifrele.',
      show: (d) => {
        const taxIdInput = getText(d, `${k}TaxIdInput`);
        if (!taxIdInput || !getText(d, `${k}Iban`)) return false;
        return !isValidOrgTaxId(taxIdInput);
      } },
  ]),
  createWrittenField(`${k}TaxId`, `${k}TaxId`, (d) => (when(d) ? getBareTaxId(getText(d, `${k}TaxIdInput`)) : null), { label: 'Cod fiscal' }),
  createTickedField(k, 'Susținerea unei organizații', k, when),
];

/** The taxpayer's own choices about one organisation. Never pre-answered. */
const createChoiceFields = (k: 'org' | 'org2', when: When): Field[] => showOnlyWhen(when, [
  { key: `${k}Years`, label: 'Pentru câți ani?', type: 'choice', req: true, options: [
    createOption('one', 'Un an'), createOption('two', '2 ani', `${k}TwoYears`)], hint: 'După 2 ani, opțiunea poate fi reînnoită.' },
  { key: `${k}Consent`, label: 'Sunteți de acord ca organizația să afle numele, CNP-ul (sau NIF-ul) dvs. și suma direcționată?', type: 'choice', req: true, options: [
    createOption('yes', 'Da', `${k}Consent`), createOption('no', 'Nu')] },
]);

const LOWER_PERCENTS = ['3', '2,5', '2', '1,5', '1', '0,5'];
/** Shares for two organisations. Always 3.5% together, so the legal maximum can't be exceeded by mistake. */
const SPLITS = ['1,75+1,75', '3+0,5', '2,5+1', '2+1,5', '1,5+2', '1+2,5', '0,5+3'];
const getShare = (index: 0 | 1) => (d: Data) => (isSplit(d) ? getText(d, 'percentSplit')?.split('+')[index] ?? null : null);

// ---- Addresses

const PLACE = { county: 'x', city: 'x', sector: 'x', street: 'x', number: 'x', building: 'x', entrance: 'x', apartment: 'x' };
/** The shared address questions, plus floor and postal code. `name` gives the layout.json name of a part. */
const createAddressQuestions = (k: string, name: (part: string) => string): Field[] => {
  const targets: Record<string, string> = { city: 'city', street: 'street', number: 'number', building: 'building', entrance: 'entrance', apartment: 'apartment' };
  const shared = createAddressFields(k, PLACE, k === 'home').map((f): Field => {
    const part = f.key.slice(k.length + 1);
    return { ...f, pdf: targets[part] && name(targets[part]), ...(part === 'county' && {
      fills: (v: string): Record<string, string> => ({ [`${k}_city`]: /^bucure[sșş]ti$/i.test(v.trim()) ? 'București' : '' }) }) };
  });
  return [
    ...shared.slice(0, -1),
    { key: `${k}_floor`, label: 'Etaj', w: 2, pdf: name('floor') },
    requireValue(shared.at(-1), 'the apartment, last of the address fields'),
    { key: `${k}_postal`, label: 'Cod poștal', w: 4, numeric: true, pdf: name('postalCode') },
  ];
};
/** Paper has one box for "county or sector". */
const createCountyOrSectorField = (k: string, when: When, pdf: string): Field => createWrittenField(`${k}_countyOrSector`, pdf, (d) => {
  if (!when(d)) return null;
  return isInBucharest(k)(d) ? getLabelledAnswer(d, `${k}_sector`, 'Sector') : getText(d, `${k}_county`);
}, { label: 'Județ/Sector' });

const getProxyName = (part: string) => `proxy${part.charAt(0).toUpperCase()}${part.slice(1)}`;

// ---- Proxy's tax ID: the instructions ask for it aligned to the right, so shorter codes start in a later box.

const proxyBoxes = layout.proxyTaxId;
const proxyTaxIds = Array.from({ length: 12 }, (_, i): Field => {
  const length = i + 1;
  const pitch = proxyBoxes.w / proxyBoxes.cells;
  const spot: TextSpot = { ...proxyBoxes, x: proxyBoxes.x + pitch * (proxyBoxes.cells - length), w: pitch * length, cells: length };
  return createWrittenField(`proxyTaxId${length}`, spot, (d) => {
    const id = getBareTaxId(getText(d, 'proxyTaxIdInput'));
    return hasProxy(d) && id.length === length ? id : null;
  }, { label: 'Cod fiscal' });
});

const form: Form = {
  prepare: ['cartea de identitate', 'numele, codul fiscal (CIF) și IBAN-ul organizației pe care o susțineți'],
  fileName: (d) => ['formular-230', d.year, d.lastName, d.firstName].filter(Boolean).join('-'),
  defaults: () => ({ year: getSuggestedYear(new Date()) }),
  steps: [
    {
      group: 'Cererea', title: 'Pentru ce an direcționați impozitul?',
      intro: 'Formularul este pentru cine a avut venituri din salarii și nu a făcut deja această alegere prin angajator.',
      sections: [
        { fields: [
          { key: 'year', label: 'Anul în care ați primit salariul', type: 'choice', req: true, pdf: 'year', options: [createYearOption(thisYear - 1), createYearOption(thisYear)] },
        ] },
        { fields: [
          { key: 'special', label: 'Vi se potrivește ceva din listă?', type: 'multi', req: true, options: [
            { ...createOption('none', 'Nimic din listă', undefined, 'Susțin o singură organizație și depun cererea în numele meu.'), exclusive: true },
            createOption('split', 'Vreau să împart suma între două organizații'),
            createOption('scholarship', 'Am plătit o bursă privată și cer banii înapoi'),
            createOption('proxy', 'Cererea este făcută prin împuternicit', undefined, 'Altcineva se ocupă de ea în numele meu.'),
            createOption('nif', 'Nu am CNP, ci număr de identificare fiscală (NIF)')] },
          { key: 'alsoOrg', label: 'Pe lângă bursă, susțineți și o organizație?', type: 'choice', req: true, options: [createOption('yes', 'Da'), createOption('no', 'Nu')],
            show: (d) => hasScholarship(d) && !isSplit(d) },
        ] },
      ],
    },
    {
      group: 'Organizația', title: 'Pe cine susțineți?', intro: 'Un ONG sau o unitate de cult. Cereți-i datele de mai jos sau căutați-le pe site-ul ei.', show: hasOrg,
      sections: [{ fields: createOrganisationFields('org', hasOrg) }, { title: 'A doua organizație', fields: createOrganisationFields('org2', isSplit) }],
    },
    {
      group: 'Organizația', title: 'Cât și pentru cât timp?', show: hasOrg,
      sections: [
        { fields: [
          { key: 'percent', label: 'Cât din impozit direcționați?', type: 'choice', req: true, show: isSingle, options: [
            createOption('max', '3,5%', undefined, 'Maximul permis.'), createOption('less', 'Mai puțin')] },
          { key: 'percentLess', label: 'Ce procent?', type: 'select', req: true, show: (d) => isSingle(d) && d.percent === 'less',
            options: LOWER_PERCENTS.map((p) => createOption(p, `${p}%`)) },
          { key: 'percentSplit', label: 'Cum împărțiți cei 3,5%?', type: 'select', req: true, show: isSplit, hint: 'Prima organizație, apoi a doua.',
            options: SPLITS.map((s) => createOption(s, s.split('+').map((p) => `${p}%`).join(' și '))) },
          createWrittenField('orgPercent', 'orgPercent', (d) =>
            (isSingle(d) ? (d.percent === 'max' ? '3,5' : d.percent === 'less' ? getText(d, 'percentLess') : null) : getShare(0)(d)), { label: 'Procentul' }),
          createWrittenField('org2Percent', 'org2Percent', getShare(1), { label: 'Procentul' }),
          { key: 'knowsAmount', type: 'check', label: 'Știu și suma în lei', hint: 'Nu e nevoie de ea: dacă nu o puteți calcula, rubrica rămâne goală.', show: hasOrg },
          { key: 'orgAmount', label: 'Suma (lei)', numeric: true, check: 'amount', req: true, pdf: 'orgAmount', show: (d) => hasOrg(d) && getFlag(d, 'knowsAmount') },
          { key: 'org2Amount', label: 'Suma pentru a doua organizație (lei)', numeric: true, check: 'amount', req: true, pdf: 'org2Amount', show: (d) => isSplit(d) && getFlag(d, 'knowsAmount') },
        ] },
        { fields: createChoiceFields('org', hasOrg) },
        { title: 'A doua organizație', fields: createChoiceFields('org2', isSplit) },
      ],
    },
    {
      group: 'Bursa privată', title: 'Ce bursă ați plătit?', show: hasScholarship,
      sections: [{ fields: [
        ...showOnlyWhen(hasScholarship, [
          { key: 'scholarshipContract', label: 'Numărul și data contractului', req: true, pdf: 'scholarshipContract', hint: 'Ex.: 12/05.03.2025' },
          { key: 'scholarshipAmount', label: 'Suma plătită în acel an (lei)', req: true, numeric: true, check: 'amount', pdf: 'scholarshipAmount' },
          { key: 'scholarshipPayments', label: 'Numărul și data documentelor de plată', req: true, pdf: 'scholarshipPayments', hint: 'Ex.: OP 45/10.03.2025' },
        ]),
        createTickedField('scholarship', 'Bursa privată', 'scholarship', hasScholarship),
      ] }],
    },
    {
      group: 'Despre dvs.', title: 'Cum vă numiți?', intro: 'Exact ca în actul de identitate.',
      sections: [{ fields: [
        { key: 'lastName', label: 'Nume', w: 3, req: true, pdf: 'lastName', auto: 'family-name' },
        { key: 'firstName', label: 'Prenume', w: 3, req: true, pdf: 'firstName', auto: 'given-name' },
        { key: 'fatherInitial', label: 'Inițiala tatălui', w: 2, req: true, pdf: 'fatherInitial', hint: 'Ex.: I.' },
        { key: 'cnp', label: 'CNP', w: 4, req: true, check: 'cnp', numeric: true, show: (d) => !usesNif(d) },
        { key: 'nif', label: 'NIF', w: 4, req: true, numeric: true, show: usesNif, hint: 'Numărul primit de la ANAF la înregistrarea fiscală.' },
        createWrittenField('taxId', 'taxId', (d) => getText(d, usesNif(d) ? 'nif' : 'cnp'), { label: 'CNP/NIF' }),
      ] }],
    },
    {
      group: 'Despre dvs.', title: 'Unde locuiți?', intro: 'Adresa din actul de identitate sau, dacă locuiți efectiv în altă parte, adresa aceea.',
      sections: [
        { fields: [...createAddressQuestions('home', (part) => part), createCountyOrSectorField('home', isAlwaysTrue, 'countyOrSector')] },
        { title: 'Contact', fields: [
          { key: 'phone', label: 'Telefon', w: 3, check: 'phone', tel: true, pdf: 'phone', auto: 'tel' },
          { key: 'email', label: 'E-mail', w: 3, check: 'email', pdf: 'email', auto: 'email' }] },
      ],
    },
    {
      group: 'Împuternicitul', title: 'Cine este împuternicitul?', intro: 'Persoana sau firma care se ocupă de cerere în numele dvs.', show: hasProxy,
      sections: [
        { fields: [
          ...showOnlyWhen(hasProxy, [
            { key: 'proxyName', label: 'Numele și prenumele sau denumirea', req: true, pdf: 'proxyName' },
            { key: 'proxyTaxIdInput', label: 'CNP sau cod fiscal', req: true, numeric: true }]),
          createWrittenField('proxyTaxId', 'proxyTaxId', (d) => {
            const id = getBareTaxId(getText(d, 'proxyTaxIdInput'));
            return hasProxy(d) && id.length > 12 ? id : null;
          }, { label: 'Cod fiscal' }),
          ...proxyTaxIds] },
        { title: 'Adresa', fields: [
          ...showOnlyWhen(hasProxy, createAddressQuestions('proxyHome', getProxyName)).map((f) => ({ ...f, auto: undefined })),
          createCountyOrSectorField('proxyHome', hasProxy, 'proxyCountyOrSector')] },
        { title: 'Contact', fields: showOnlyWhen(hasProxy, [
          { key: 'proxyPhone', label: 'Telefon', w: 3, check: 'phone', tel: true, pdf: 'proxyPhone' },
          { key: 'proxyEmail', label: 'E-mail', w: 3, check: 'email', pdf: 'proxyEmail' }]) },
      ],
    },
    {
      group: 'Gata', title: 'Descărcați cererea', final: true,
      // Nothing left to ask: the heading of the annex repeats earlier answers.
      sections: [{ fields: [
        createWrittenField('annexNumber', 'annexNumber', (d) => (isSplit(d) ? '1' : null), { label: 'Anexa nr.' }),
        createWrittenField('annexFrom', 'annexFrom', (d) => (isSplit(d) ? '1' : null), { label: 'Anexele nr.' }),
        createWrittenField('annexTo', 'annexTo', (d) => (isSplit(d) ? '1' : null), { label: 'Anexele nr.' }),
        createWrittenField('annexYear', 'annexYear', (d) => (isSplit(d) ? getText(d, 'year') : null), { label: 'Anul' }),
        createWrittenField('annexTaxId', 'annexTaxId', (d) => (isSplit(d) ? getText(d, usesNif(d) ? 'nif' : 'cnp') : null), { label: 'CNP/NIF' }),
      ] }],
    },
  ],
  pages: (d) => (isSplit(d) ? [0, 1] : [0]),
  after: (d) => [
    isSplit(d) ? 'Tipăriți ambele pagini, în două exemplare: unul se depune, celălalt rămâne la dvs.'
      : 'Tipăriți cererea în două exemplare: unul se depune, celălalt rămâne la dvs.',
    hasProxy(d) ? 'Semnătura împuternicitului are caseta ei, separată de „Semnătură contribuabil”.'
      : `Semnați în caseta „Semnătură contribuabil”${isSplit(d) ? ', pe fiecare pagină' : ''}.`,
    `Depuneți originalul la ANAF, la registratură sau prin poștă, cu confirmare de primire${isSingle(d) && !hasScholarship(d) ? '. Îl puteți da și direct organizației pe care o susțineți' : ''}.`,
    ...(d.year ? [`Termenul este 25 mai ${Number(d.year) + 1} inclusiv.`] : []),
  ],
  attachments: (d) => (hasScholarship(d)
    ? ['Copie după contractul de bursă, cu mențiunea „conform cu originalul”', 'Copii după documentele de plată a bursei, cu mențiunea „conform cu originalul”'] : []),
  unused: [
    'fax', 'proxyFax', // optional on paper, and hardly anyone has one
    'taxpayerSignature', 'proxySignature', 'annexTaxpayerSignature', 'annexProxySignature', // signed by hand
    'officeNumber', 'officeDate', // filled in by ANAF
    'annexScholarship', 'annexScholarshipContract', 'annexScholarshipAmount', 'annexScholarshipPayments', // a second scholarship
  ],
};

export default form;

/** Requests for a year are filed until 25 May of the next one, so after that the current year is suggested. */
function getSuggestedYear(
  /** The moment the form is opened. */
  now: Date,
): string {
  return String(now.getFullYear() - (now.getMonth() * 100 + now.getDate() > 425 ? 0 : 1));
}

/** Checks the check digit of a Romanian organisation's tax ID (CUI/CIF). */
function isValidOrgTaxId(
  /** The tax ID as typed, with or without "RO" and spaces. */
  typedTaxId: string,
): boolean {
  const bareTaxId = getBareTaxId(typedTaxId);
  if (!/^\d{2,10}$/.test(bareTaxId)) return false;
  const weights = '753217532';
  const weightedSum = [...bareTaxId.slice(0, -1).padStart(9, '0')]
    .reduce((sum, digit, digitIndex) => sum + Number(digit) * Number(weights.charAt(digitIndex)), 0);
  return ((weightedSum * 10) % 11) % 10 === Number(bareTaxId.at(-1));
}

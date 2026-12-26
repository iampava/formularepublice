// ANAF form 230: direct up to 3.5% of the yearly tax on salaries to an NGO or a religious unit.
// `pdf` names refer to layout.json. Page 1 is the request, page 2 its annex (only used for a second organisation).
//
// template.pdf is the first two pages of static.anaf.ro/static/10/Anaf/formulare/230_OPANAF_103_2025.pdf (the other
// five are instructions). ANAF draws the letter boxes for the year and tax IDs as form inputs, which the app removes,
// so those five drawings were moved into the page itself. It renders identically to the original.

import { createAddressFields, isAlwaysTrue, hasChosen, isInBucharest, showOnlyWhen, createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, TextSpot, When } from '@formulare/engine/types';
import layout from './layout.json';

// ---- When things apply

const hasScholarship: When = (answers) => hasChosen(answers, 'special', 'scholarship');
const isSplit: When = (answers) => hasChosen(answers, 'special', 'split');
const hasProxy: When = (answers) => hasChosen(answers, 'special', 'proxy');
const usesNif: When = (answers) => hasChosen(answers, 'special', 'nif');
/** Everyone supports an organisation, except people who only want a scholarship refunded. */
const hasOrg: When = (answers) => Boolean(answers.special?.length) && (!hasScholarship(answers) || isSplit(answers) || answers.alsoOrg === 'yes');
const isSingle: When = (answers) => hasOrg(answers) && !isSplit(answers);

// ---- Year

/**
 * Suggests the year to direct the tax for. Requests for a year are filed until 25 May of the next one, so after that
 * the current year is suggested.
 */
export function getSuggestedYear(
  /** The moment the form is opened. */
  now: Date,
): string {
  return String(now.getFullYear() - (now.getMonth() * 100 + now.getDate() > 425 ? 0 : 1));
}
const thisYear = new Date().getFullYear();

// ---- Organisations

/**
 * Checks the check digit of a Romanian organisation's tax ID (CUI/CIF).
 */
export function isValidOrgTaxId(
  /** The tax ID as typed, with or without the "RO" prefix and spaces. */
  typedTaxId: string,
): boolean {
  const bareTaxId = getBareTaxId(typedTaxId);
  if (!/^\d{2,10}$/.test(bareTaxId)) return false;
  const weightedSum = [...bareTaxId.slice(0, -1).padStart(9, '0')].reduce((sum, digit, digitIndex) => sum + Number(digit) * Number('753217532'[digitIndex]), 0);
  return ((weightedSum * 10) % 11) % 10 === Number(bareTaxId.at(-1));
}

const LOWER_PERCENTS = ['3', '2,5', '2', '1,5', '1', '0,5'];
/** Shares for two organisations. Always 3.5% together, so the legal maximum can't be exceeded by mistake. */
const SPLITS = ['1,75+1,75', '3+0,5', '2,5+1', '2+1,5', '1,5+2', '1+2,5', '0,5+3'];

// ---- Addresses

const PLACE = { county: 'x', city: 'x', sector: 'x', street: 'x', number: 'x', building: 'x', entrance: 'x', apartment: 'x' };

// ---- Proxy's tax ID: the instructions ask for it aligned to the right, so shorter codes start in a later box.

const proxyBoxes = layout.proxyTaxId;
const proxyTaxIds = Array.from({ length: 12 }, (_, lengthIndex): Field => {
  const length = lengthIndex + 1;
  const pitch = proxyBoxes.w / proxyBoxes.cells;
  const spot: TextSpot = { ...proxyBoxes, x: proxyBoxes.x + pitch * (proxyBoxes.cells - length), w: pitch * length, cells: length };
  return createPrintedField(`proxyTaxId${length}`, 'Cod fiscal', spot, (answers) => {
    const bareTaxId = getBareTaxId(answers.proxyTaxIdInput);
    return hasProxy(answers) && bareTaxId.length === length ? bareTaxId : undefined;
  });
});

const form: Form = {
  prepare: ['cartea de identitate', 'numele, codul fiscal (CIF) și IBAN-ul organizației pe care o susțineți'],
  fileName: (answers) => ['formular-230', answers.year, answers.lastName, answers.firstName].filter(Boolean).join('-'),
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
            show: (answers) => hasScholarship(answers) && !isSplit(answers) },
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
          { key: 'percentLess', label: 'Ce procent?', type: 'select', req: true, show: (answers) => isSingle(answers) && answers.percent === 'less',
            options: LOWER_PERCENTS.map((percent) => createOption(percent, `${percent}%`)) },
          { key: 'percentSplit', label: 'Cum împărțiți cei 3,5%?', type: 'select', req: true, show: isSplit, hint: 'Prima organizație, apoi a doua.',
            options: SPLITS.map((split) => createOption(split, split.split('+').map((share) => `${share}%`).join(' și '))) },
          createPrintedField('orgPercent', 'Procentul', 'orgPercent', (answers) =>
            (isSingle(answers) ? (answers.percent === 'max' ? '3,5' : answers.percent === 'less' ? answers.percentLess : undefined) : getShare(0)(answers))),
          createPrintedField('org2Percent', 'Procentul', 'org2Percent', getShare(1)),
          { key: 'knowsAmount', type: 'check', label: 'Știu și suma în lei', hint: 'Nu e nevoie de ea: dacă nu o puteți calcula, rubrica rămâne goală.', show: hasOrg },
          { key: 'orgAmount', label: 'Suma (lei)', numeric: true, check: 'amount', req: true, pdf: 'orgAmount', show: (answers) => hasOrg(answers) && Boolean(answers.knowsAmount) },
          { key: 'org2Amount', label: 'Suma pentru a doua organizație (lei)', numeric: true, check: 'amount', req: true, pdf: 'org2Amount', show: (answers) => isSplit(answers) && Boolean(answers.knowsAmount) },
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
        { key: 'cnp', label: 'CNP', w: 4, req: true, check: 'cnp', numeric: true, show: (answers) => !usesNif(answers) },
        { key: 'nif', label: 'NIF', w: 4, req: true, numeric: true, show: usesNif, hint: 'Numărul primit de la ANAF la înregistrarea fiscală.' },
        createPrintedField('taxId', 'CNP/NIF', 'taxId', (answers) => (usesNif(answers) ? answers.nif : answers.cnp)),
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
          createPrintedField('proxyTaxId', 'Cod fiscal', 'proxyTaxId', (answers) => {
            const bareTaxId = getBareTaxId(answers.proxyTaxIdInput);
            return hasProxy(answers) && bareTaxId.length > 12 ? bareTaxId : undefined;
          }),
          ...proxyTaxIds] },
        { title: 'Adresa', fields: [
          ...showOnlyWhen(hasProxy, createAddressQuestions('proxyHome', getProxyName)).map((field) => ({ ...field, auto: undefined })),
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
        createPrintedField('annexNumber', 'Anexa nr.', 'annexNumber', (answers) => (isSplit(answers) ? '1' : undefined)),
        createPrintedField('annexFrom', 'Anexele nr.', 'annexFrom', (answers) => (isSplit(answers) ? '1' : undefined)),
        createPrintedField('annexTo', 'Anexele nr.', 'annexTo', (answers) => (isSplit(answers) ? '1' : undefined)),
        createPrintedField('annexYear', 'Anul', 'annexYear', (answers) => (isSplit(answers) ? answers.year : undefined)),
        createPrintedField('annexTaxId', 'CNP/NIF', 'annexTaxId', (answers) => (isSplit(answers) ? (usesNif(answers) ? answers.nif : answers.cnp) : undefined)),
      ] }],
    },
  ],
  pages: (answers) => (isSplit(answers) ? [0, 1] : [0]),
  after: (answers) => [
    isSplit(answers) ? 'Tipăriți ambele pagini, în două exemplare: unul se depune, celălalt rămâne la dvs.'
      : 'Tipăriți cererea în două exemplare: unul se depune, celălalt rămâne la dvs.',
    hasProxy(answers) ? 'Semnătura împuternicitului are caseta ei, separată de „Semnătură contribuabil”.'
      : `Semnați în caseta „Semnătură contribuabil”${isSplit(answers) ? ', pe fiecare pagină' : ''}.`,
    `Depuneți originalul la ANAF, la registratură sau prin poștă, cu confirmare de primire${isSingle(answers) && !hasScholarship(answers) ? '. Îl puteți da și direct organizației pe care o susțineți' : ''}.`,
    ...(answers.year ? [`Termenul este 25 mai ${Number(answers.year) + 1} inclusiv.`] : []),
  ],
  attachments: (answers) => (hasScholarship(answers)
    ? ['Copie după contractul de bursă, cu mențiunea „conform cu originalul”', 'Copii după documentele de plată a bursei, cu mențiunea „conform cu originalul”'] : []),
  unused: [
    'fax', 'proxyFax', // optional on paper, and hardly anyone has one
    'taxpayerSignature', 'proxySignature', 'annexTaxpayerSignature', 'annexProxySignature', // signed by hand
    'officeNumber', 'officeDate', // filled in by ANAF
    'annexScholarship', 'annexScholarshipContract', 'annexScholarshipAmount', 'annexScholarshipPayments', // a second scholarship
  ],
};

export default form;

/**
 * Creates an answer we work out and only print.
 */
function createPrintedField(
  /** Key of the field. */
  key: string,
  /** Label shown when reviewing the answers. */
  label: string,
  /** Where on paper the answer goes. */
  pdf: Field['pdf'],
  /** Works out the printed text from the answers. */
  getText: (answers: Data) => string | undefined,
): Field {
  return { key, label, pdf, derive: { when: isAlwaysTrue, get: getText } };
}

/**
 * Creates a box on paper that is ticked because of an earlier answer.
 */
function createTickedField(
  /** Key of the field. */
  key: string,
  /** Label shown when reviewing the answers. */
  label: string,
  /** layout.json name of the box. */
  box: string,
  /** When the box is ticked. */
  when: When,
): Field {
  return { key, label, type: 'choice', options: [createOption('yes', 'Da', box)], derive: { when: isAlwaysTrue, get: (answers) => (when(answers) ? 'yes' : undefined) } };
}

function createYearOption(year: number) {
  return createOption(String(year), String(year), undefined, `Se depune până la 25 mai ${year + 1} inclusiv.`);
}

/**
 * The digits of a tax id, without the RO prefix or spaces: "RO 123456" -> "123456".
 */
function getBareTaxId(
  /** The tax id as typed. */
  typedTaxId?: string,
): string {
  return (typedTaxId ?? '').replace(/^\s*RO/i, '').replace(/\s/g, '');
}

/**
 * Creates the questions identifying one organisation, plus its printed tax ID and ticked box.
 */
function createOrganisationFields(
  /** Key prefix of the organisation, also its layout.json prefix. */
  orgKey: 'org' | 'org2',
  /** When the organisation is supported. */
  when: When,
): Field[] {
  return [
    ...showOnlyWhen(when, [
      { key: `${orgKey}Name`, label: 'Numele organizației', req: true, pdf: `${orgKey}Name`, hint: 'Numele complet, cum apare în acte.' },
      { key: `${orgKey}TaxIdInput`, label: 'Codul fiscal (CIF)', req: true, numeric: true },
      { key: `${orgKey}Iban`, label: 'Contul bancar (IBAN)', req: true, check: 'iban', pdf: `${orgKey}Iban` },
      // Shown once the user has moved on to the IBAN, so that it doesn't flash while typing.
      { key: `${orgKey}TaxIdWarning`, type: 'note', label: 'Codul fiscal nu pare corect. Verificați cifrele.',
        show: (answers) => Boolean(answers[`${orgKey}TaxIdInput`] && answers[`${orgKey}Iban`]) && !isValidOrgTaxId(answers[`${orgKey}TaxIdInput`]) },
    ]),
    createPrintedField(`${orgKey}TaxId`, 'Cod fiscal', `${orgKey}TaxId`, (answers) => (when(answers) ? getBareTaxId(answers[`${orgKey}TaxIdInput`]) : undefined)),
    createTickedField(orgKey, 'Susținerea unei organizații', orgKey, when),
  ];
}

/**
 * Creates the taxpayer's own choices about one organisation. Never pre-answered.
 */
function createChoiceFields(
  /** Key prefix of the organisation, also its layout.json prefix. */
  orgKey: 'org' | 'org2',
  /** When the organisation is supported. */
  when: When,
): Field[] {
  return showOnlyWhen(when, [
    { key: `${orgKey}Years`, label: 'Pentru câți ani?', type: 'choice', req: true, options: [
      createOption('one', 'Un an'), createOption('two', '2 ani', `${orgKey}TwoYears`)], hint: 'După 2 ani, opțiunea poate fi reînnoită.' },
    { key: `${orgKey}Consent`, label: 'Sunteți de acord ca organizația să afle numele, CNP-ul (sau NIF-ul) dvs. și suma direcționată?', type: 'choice', req: true, options: [
      createOption('yes', 'Da', `${orgKey}Consent`), createOption('no', 'Nu')] },
  ]);
}

/**
 * Creates a getter for the share of one of two organisations, when the sum is split.
 */
function getShare(
  /** 0 for the first organisation, 1 for the second. */
  orgIndex: 0 | 1,
) {
  return (answers: Data) => (isSplit(answers) ? answers.percentSplit?.split('+')[orgIndex] : undefined);
}

/**
 * Creates the shared address questions, plus floor and postal code.
 */
function createAddressQuestions(
  /** Key prefix of the address fields. */
  addressKey: string,
  /** Gives the layout.json name of a part of the address. */
  getPdfName: (part: string) => string,
): Field[] {
  const targets: Record<string, string> = { city: 'city', street: 'street', number: 'number', building: 'building', entrance: 'entrance', apartment: 'apartment' };
  const sharedFields = createAddressFields(addressKey, PLACE, addressKey === 'home').map((field): Field => {
    const part = field.key.slice(addressKey.length + 1);
    return { ...field, pdf: targets[part] && getPdfName(targets[part]), ...(part === 'county' && {
      fills: (county: string): Record<string, string> => ({ [`${addressKey}_city`]: /^bucure[sșş]ti$/i.test(county.trim()) ? 'București' : '' }) }) };
  });
  return [
    ...sharedFields.slice(0, -1),
    { key: `${addressKey}_floor`, label: 'Etaj', w: 2, pdf: getPdfName('floor') },
    sharedFields.at(-1)!,
    { key: `${addressKey}_postal`, label: 'Cod poștal', w: 4, numeric: true, pdf: getPdfName('postalCode') },
  ];
}

/**
 * Creates the printed "county or sector" answer: paper has one box for both.
 */
function createCountyOrSectorField(
  /** Key prefix of the address fields. */
  addressKey: string,
  /** When the address is printed. */
  when: When,
  /** layout.json name of the box. */
  pdf: string,
): Field {
  return createPrintedField(`${addressKey}_countyOrSector`, 'Județ/Sector', pdf, (answers) => {
    if (!when(answers)) return undefined;
    return isInBucharest(addressKey)(answers) ? answers[`${addressKey}_sector`] && `Sector ${answers[`${addressKey}_sector`]}` : answers[`${addressKey}_county`];
  });
}

function getProxyName(part: string) {
  return `proxy${part[0].toUpperCase()}${part.slice(1)}`;
}

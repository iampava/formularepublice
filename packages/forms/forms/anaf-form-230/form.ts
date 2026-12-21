// ANAF form 230: direct up to 3.5% of the yearly tax on salaries to an NGO or a religious unit.
// `pdf` names refer to layout.json. Page 1 is the request, page 2 its annex (only used for a second organisation).
//
// template.pdf is the first two pages of static.anaf.ro/static/10/Anaf/formulare/230_OPANAF_103_2025.pdf (the other
// five are instructions). ANAF draws the letter boxes for the year and tax IDs as form inputs, which the app removes,
// so those five drawings were moved into the page itself. It renders identically to the original.

import { addressFields, always, has, inBucharest, only, opt } from '@formulare/engine/kit';
import type { Data, Field, Form, TextSpot, When } from '@formulare/engine/types';
import layout from './layout.json';

// ---- When things apply

const hasScholarship: When = (d) => has(d, 'special', 'scholarship');
const isSplit: When = (d) => has(d, 'special', 'split');
const hasProxy: When = (d) => has(d, 'special', 'proxy');
const usesNif: When = (d) => has(d, 'special', 'nif');
/** Everyone supports an organisation, except people who only want a scholarship refunded. */
const hasOrg: When = (d) => Boolean(d.special?.length) && (!hasScholarship(d) || isSplit(d) || d.alsoOrg === 'yes');
const isSingle: When = (d) => hasOrg(d) && !isSplit(d);

/** An answer we work out and only print. */
const printed = (key: string, label: string, pdf: Field['pdf'], get: (d: Data) => string | undefined): Field =>
  ({ key, label, pdf, derive: { when: always, get } });
/** A box on paper that is ticked because of an earlier answer. */
const ticked = (key: string, label: string, box: string, when: When): Field =>
  ({ key, label, type: 'choice', options: [opt('yes', 'Da', box)], derive: { when: always, get: (d) => (when(d) ? 'yes' : undefined) } });

// ---- Year

/** Requests for a year are filed until 25 May of the next one, so after that the current year is suggested. */
export const suggestedYear = (now: Date) => String(now.getFullYear() - (now.getMonth() * 100 + now.getDate() > 425 ? 0 : 1));
const thisYear = new Date().getFullYear();
const yearOption = (year: number) => opt(String(year), String(year), undefined, `Se depune până la 25 mai ${year + 1} inclusiv.`);

// ---- Organisations

/** "RO 123456" -> "123456" */
const bareTaxId = (v?: string) => (v ?? '').replace(/^\s*RO/i, '').replace(/\s/g, '');
/** Check digit of a Romanian organisation's tax ID (CUI/CIF). */
export function isValidOrgTaxId(v: string): boolean {
  const id = bareTaxId(v);
  if (!/^\d{2,10}$/.test(id)) return false;
  const sum = [...id.slice(0, -1).padStart(9, '0')].reduce((s, c, i) => s + Number(c) * Number('753217532'[i]), 0);
  return ((sum * 10) % 11) % 10 === Number(id.at(-1));
}

const organisation = (k: 'org' | 'org2', when: When): Field[] => [
  ...only(when, [
    { key: `${k}Name`, label: 'Numele organizației', req: true, pdf: `${k}Name`, hint: 'Numele complet, cum apare în acte.' },
    { key: `${k}TaxIdInput`, label: 'Codul fiscal (CIF)', req: true, numeric: true },
    { key: `${k}Iban`, label: 'Contul bancar (IBAN)', req: true, check: 'iban', pdf: `${k}Iban` },
    // Shown once the user has moved on to the IBAN, so that it doesn't flash while typing.
    { key: `${k}TaxIdWarning`, type: 'note', label: 'Codul fiscal nu pare corect. Verificați cifrele.',
      show: (d) => Boolean(d[`${k}TaxIdInput`] && d[`${k}Iban`]) && !isValidOrgTaxId(d[`${k}TaxIdInput`]) },
  ]),
  printed(`${k}TaxId`, 'Cod fiscal', `${k}TaxId`, (d) => (when(d) ? bareTaxId(d[`${k}TaxIdInput`]) : undefined)),
  ticked(k, 'Susținerea unei organizații', k, when),
];

/** The taxpayer's own choices about one organisation. Never pre-answered. */
const choices = (k: 'org' | 'org2', when: When): Field[] => only(when, [
  { key: `${k}Years`, label: 'Pentru câți ani?', type: 'choice', req: true, options: [
    opt('one', 'Un an'), opt('two', '2 ani', `${k}TwoYears`)], hint: 'După 2 ani, opțiunea poate fi reînnoită.' },
  { key: `${k}Consent`, label: 'Sunteți de acord ca organizația să afle numele, CNP-ul (sau NIF-ul) dvs. și suma direcționată?', type: 'choice', req: true, options: [
    opt('yes', 'Da', `${k}Consent`), opt('no', 'Nu')] },
]);

const LOWER_PERCENTS = ['3', '2,5', '2', '1,5', '1', '0,5'];
/** Shares for two organisations. Always 3.5% together, so the legal maximum can't be exceeded by mistake. */
const SPLITS = ['1,75+1,75', '3+0,5', '2,5+1', '2+1,5', '1,5+2', '1+2,5', '0,5+3'];
const share = (index: 0 | 1) => (d: Data) => (isSplit(d) ? d.percentSplit?.split('+')[index] : undefined);

// ---- Addresses

const PLACE = { county: 'x', city: 'x', sector: 'x', street: 'x', number: 'x', building: 'x', entrance: 'x', apartment: 'x' };
/** The shared address questions, plus floor and postal code. `name` gives the layout.json name of a part. */
const address = (k: string, name: (part: string) => string): Field[] => {
  const targets: Record<string, string> = { city: 'city', street: 'street', number: 'number', building: 'building', entrance: 'entrance', apartment: 'apartment' };
  const shared = addressFields(k, PLACE, k === 'home').map((f): Field => {
    const part = f.key.slice(k.length + 1);
    return { ...f, pdf: targets[part] && name(targets[part]), ...(part === 'county' && {
      fills: (v: string): Record<string, string> => ({ [`${k}_city`]: /^bucure[sșş]ti$/i.test(v.trim()) ? 'București' : '' }) }) };
  });
  return [
    ...shared.slice(0, -1),
    { key: `${k}_floor`, label: 'Etaj', w: 2, pdf: name('floor') },
    shared.at(-1)!,
    { key: `${k}_postal`, label: 'Cod poștal', w: 4, numeric: true, pdf: name('postalCode') },
  ];
};
/** Paper has one box for "county or sector". */
const countyOrSector = (k: string, when: When, pdf: string): Field => printed(`${k}_countyOrSector`, 'Județ/Sector', pdf, (d) => {
  if (!when(d)) return undefined;
  return inBucharest(k)(d) ? d[`${k}_sector`] && `Sector ${d[`${k}_sector`]}` : d[`${k}_county`];
});

const proxyName = (part: string) => `proxy${part[0].toUpperCase()}${part.slice(1)}`;

// ---- Proxy's tax ID: the instructions ask for it aligned to the right, so shorter codes start in a later box.

const proxyBoxes = layout.proxyTaxId;
const proxyTaxIds = Array.from({ length: 12 }, (_, i): Field => {
  const length = i + 1;
  const pitch = proxyBoxes.w / proxyBoxes.cells;
  const spot: TextSpot = { ...proxyBoxes, x: proxyBoxes.x + pitch * (proxyBoxes.cells - length), w: pitch * length, cells: length };
  return printed(`proxyTaxId${length}`, 'Cod fiscal', spot, (d) => {
    const id = bareTaxId(d.proxyTaxIdInput);
    return hasProxy(d) && id.length === length ? id : undefined;
  });
});

const form: Form = {
  prepare: ['cartea de identitate', 'numele, codul fiscal (CIF) și IBAN-ul organizației pe care o susțineți'],
  fileName: (d) => ['formular-230', d.year, d.lastName, d.firstName].filter(Boolean).join('-'),
  defaults: () => ({ year: suggestedYear(new Date()) }),
  steps: [
    {
      group: 'Cererea', title: 'Pentru ce an direcționați impozitul?',
      intro: 'Formularul este pentru cine a avut venituri din salarii și nu a făcut deja această alegere prin angajator.',
      sections: [
        { fields: [
          { key: 'year', label: 'Anul în care ați primit salariul', type: 'choice', req: true, pdf: 'year', options: [yearOption(thisYear - 1), yearOption(thisYear)] },
        ] },
        { fields: [
          { key: 'special', label: 'Vi se potrivește ceva din listă?', type: 'multi', req: true, options: [
            { ...opt('none', 'Nimic din listă', undefined, 'Susțin o singură organizație și depun cererea în numele meu.'), exclusive: true },
            opt('split', 'Vreau să împart suma între două organizații'),
            opt('scholarship', 'Am plătit o bursă privată și cer banii înapoi'),
            opt('proxy', 'Cererea este făcută prin împuternicit', undefined, 'Altcineva se ocupă de ea în numele meu.'),
            opt('nif', 'Nu am CNP, ci număr de identificare fiscală (NIF)')] },
          { key: 'alsoOrg', label: 'Pe lângă bursă, susțineți și o organizație?', type: 'choice', req: true, options: [opt('yes', 'Da'), opt('no', 'Nu')],
            show: (d) => hasScholarship(d) && !isSplit(d) },
        ] },
      ],
    },
    {
      group: 'Organizația', title: 'Pe cine susțineți?', intro: 'Un ONG sau o unitate de cult. Cereți-i datele de mai jos sau căutați-le pe site-ul ei.', show: hasOrg,
      sections: [{ fields: organisation('org', hasOrg) }, { title: 'A doua organizație', fields: organisation('org2', isSplit) }],
    },
    {
      group: 'Organizația', title: 'Cât și pentru cât timp?', show: hasOrg,
      sections: [
        { fields: [
          { key: 'percent', label: 'Cât din impozit direcționați?', type: 'choice', req: true, show: isSingle, options: [
            opt('max', '3,5%', undefined, 'Maximul permis.'), opt('less', 'Mai puțin')] },
          { key: 'percentLess', label: 'Ce procent?', type: 'select', req: true, show: (d) => isSingle(d) && d.percent === 'less',
            options: LOWER_PERCENTS.map((p) => opt(p, `${p}%`)) },
          { key: 'percentSplit', label: 'Cum împărțiți cei 3,5%?', type: 'select', req: true, show: isSplit, hint: 'Prima organizație, apoi a doua.',
            options: SPLITS.map((s) => opt(s, s.split('+').map((p) => `${p}%`).join(' și '))) },
          printed('orgPercent', 'Procentul', 'orgPercent', (d) =>
            (isSingle(d) ? (d.percent === 'max' ? '3,5' : d.percent === 'less' ? d.percentLess : undefined) : share(0)(d))),
          printed('org2Percent', 'Procentul', 'org2Percent', share(1)),
          { key: 'knowsAmount', type: 'check', label: 'Știu și suma în lei', hint: 'Nu e nevoie de ea: dacă nu o puteți calcula, rubrica rămâne goală.', show: hasOrg },
          { key: 'orgAmount', label: 'Suma (lei)', numeric: true, check: 'amount', req: true, pdf: 'orgAmount', show: (d) => hasOrg(d) && Boolean(d.knowsAmount) },
          { key: 'org2Amount', label: 'Suma pentru a doua organizație (lei)', numeric: true, check: 'amount', req: true, pdf: 'org2Amount', show: (d) => isSplit(d) && Boolean(d.knowsAmount) },
        ] },
        { fields: choices('org', hasOrg) },
        { title: 'A doua organizație', fields: choices('org2', isSplit) },
      ],
    },
    {
      group: 'Bursa privată', title: 'Ce bursă ați plătit?', show: hasScholarship,
      sections: [{ fields: [
        ...only(hasScholarship, [
          { key: 'scholarshipContract', label: 'Numărul și data contractului', req: true, pdf: 'scholarshipContract', hint: 'Ex.: 12/05.03.2025' },
          { key: 'scholarshipAmount', label: 'Suma plătită în acel an (lei)', req: true, numeric: true, check: 'amount', pdf: 'scholarshipAmount' },
          { key: 'scholarshipPayments', label: 'Numărul și data documentelor de plată', req: true, pdf: 'scholarshipPayments', hint: 'Ex.: OP 45/10.03.2025' },
        ]),
        ticked('scholarship', 'Bursa privată', 'scholarship', hasScholarship),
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
        printed('taxId', 'CNP/NIF', 'taxId', (d) => (usesNif(d) ? d.nif : d.cnp)),
      ] }],
    },
    {
      group: 'Despre dvs.', title: 'Unde locuiți?', intro: 'Adresa din actul de identitate sau, dacă locuiți efectiv în altă parte, adresa aceea.',
      sections: [
        { fields: [...address('home', (part) => part), countyOrSector('home', always, 'countyOrSector')] },
        { title: 'Contact', fields: [
          { key: 'phone', label: 'Telefon', w: 3, check: 'phone', tel: true, pdf: 'phone', auto: 'tel' },
          { key: 'email', label: 'E-mail', w: 3, check: 'email', pdf: 'email', auto: 'email' }] },
      ],
    },
    {
      group: 'Împuternicitul', title: 'Cine este împuternicitul?', intro: 'Persoana sau firma care se ocupă de cerere în numele dvs.', show: hasProxy,
      sections: [
        { fields: [
          ...only(hasProxy, [
            { key: 'proxyName', label: 'Numele și prenumele sau denumirea', req: true, pdf: 'proxyName' },
            { key: 'proxyTaxIdInput', label: 'CNP sau cod fiscal', req: true, numeric: true }]),
          printed('proxyTaxId', 'Cod fiscal', 'proxyTaxId', (d) => {
            const id = bareTaxId(d.proxyTaxIdInput);
            return hasProxy(d) && id.length > 12 ? id : undefined;
          }),
          ...proxyTaxIds] },
        { title: 'Adresa', fields: [
          ...only(hasProxy, address('proxyHome', proxyName)).map((f) => ({ ...f, auto: undefined })),
          countyOrSector('proxyHome', hasProxy, 'proxyCountyOrSector')] },
        { title: 'Contact', fields: only(hasProxy, [
          { key: 'proxyPhone', label: 'Telefon', w: 3, check: 'phone', tel: true, pdf: 'proxyPhone' },
          { key: 'proxyEmail', label: 'E-mail', w: 3, check: 'email', pdf: 'proxyEmail' }]) },
      ],
    },
    {
      group: 'Gata', title: 'Descărcați cererea', final: true,
      // Nothing left to ask: the heading of the annex repeats earlier answers.
      sections: [{ fields: [
        printed('annexNumber', 'Anexa nr.', 'annexNumber', (d) => (isSplit(d) ? '1' : undefined)),
        printed('annexFrom', 'Anexele nr.', 'annexFrom', (d) => (isSplit(d) ? '1' : undefined)),
        printed('annexTo', 'Anexele nr.', 'annexTo', (d) => (isSplit(d) ? '1' : undefined)),
        printed('annexYear', 'Anul', 'annexYear', (d) => (isSplit(d) ? d.year : undefined)),
        printed('annexTaxId', 'CNP/NIF', 'annexTaxId', (d) => (isSplit(d) ? (usesNif(d) ? d.nif : d.cnp) : undefined)),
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

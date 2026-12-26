// State child allowance application.
// template.pdf is the official file without its 337,000 empty leftover objects (17 MB -> 0.25 MB); the pages are identical.
// `pdf` names refer to layout.json; `mirror` = take the answer from another question.

import * as kit from '@formulare/engine/kit';
import { BIRTH_CERTIFICATE, createAddressFields, isAlwaysTrue, combineConditions, getBankFromIban, hasChosen, mirrorFieldsFrom, createNoYesOptions, showOnlyWhen, createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, Option, Step, When } from '@formulare/engine/types';

/** The document types listed in the footnote of this form. */
const ROMANIAN_IDS = kit.ROMANIAN_IDS.filter((o) => ['CI', 'BI', 'CIP'].includes(o.value));
const FOREIGN_IDS = [createOption('LST', 'LST – legitimație de ședere temporară'), createOption('DI', 'DI – document de identitate')];
const ID_GROUPS: [string, Option[]][] = [['Cetățeni români', ROMANIAN_IDS], ['Cetățeni străini sau apatrizi', FOREIGN_IDS]];

const CHILDREN = [1, 2, 3, 4];
const countChildren = (d: Data) => Number(d.childCount || 0);
const exists = (i: number): When => (d) => i <= Math.max(1, countChildren(d));

const ROLES: [string, string][] = [
  ['naturalParent', 'Părinte'], ['adoptiveParent', 'Părinte adoptiv'], ['guardian', 'Tutore'], ['curator', 'Curator'],
  ['placement', 'Persoană sau familie de plasament'], ['fosterCarer', 'Asistent maternal'],
  ['preAdoption', 'Persoană căreia i s-a încredințat copilul în vederea adopției'],
];
/** Still true if the count went back to 1 afterwards: the child's own screen then asks. */
const varies: When = (d) => d.role === 'varies';
const getRoleOf = (d: Data, i: number): string | undefined => (varies(d) ? d[`child${i}_role`] : d.role);
/** Is the applicant any of these for at least one child? */
const isAny = (...roles: string[]): When => (d) => CHILDREN.some((i) => exists(i)(d) && roles.includes(getRoleOf(d, i) ?? ''));
const isParent = isAny('naturalParent', 'adoptiveParent');
const isInPlacement = isAny('placement', 'fosterCarer');
const hasDisability: When = (d) => CHILDREN.some((i) => exists(i)(d) && d[`child${i}_disability`] === 'yes');
const hasOtherParent: When = (d) => isParent(d) && d.otherParent === 'yes';
const otherParentDied: When = (d) => isParent(d) && d.otherParent === 'deceased';

const getFullName = (d: Data, person: string) => [d[`${person}_lastName`], d[`${person}_firstName`]].filter(Boolean).join(' ') || undefined;
/** Parents and their children usually share the surname. */
const suggestChildSurnames = (v: string, d: Data): Record<string, string> =>
  Object.fromEntries(CHILDREN.filter((i) => ['naturalParent', 'adoptiveParent'].includes(getRoleOf(d, i) ?? '')).map((i) => [`child${i}_lastName`, v]));

/** An answer that is only written on the PDF, never asked. */
const createWrittenField = (key: string, label: string, pdf: string, get: (d: Data) => string | undefined, extra: Partial<Field> = {}): Field =>
  ({ key, label, pdf, derive: { when: isAlwaysTrue, get }, ...extra });
const createTickedField = (key: string, label: string, when: When): Field =>
  ({ key: `attached_${key}`, label, type: 'choice', options: [createOption('yes', 'Da', `attached.${key}`)], derive: { when: isAlwaysTrue, get: (d) => (when(d) ? 'yes' : undefined) } });

const createIdentityFields = (p: string): Field[] => [
  { key: `${p}_lastName`, label: 'Nume', w: 3, req: true, pdf: `${p}.lastName`, ...(p === 'applicant' ? { auto: 'family-name', fills: suggestChildSurnames } : {}) },
  { key: `${p}_firstName`, label: 'Prenume', w: 3, req: true, pdf: `${p}.firstName`, ...(p === 'applicant' ? { auto: 'given-name' } : {}) },
  { key: `${p}_cnp`, label: 'CNP', req: (d) => !['LST', 'DI'].includes(d[`${p}_idType`]), check: 'cnp', numeric: true, pdf: `${p}.cnp` },
  { key: `${p}_idType`, label: 'Tipul actului', type: 'select', req: true, groups: ID_GROUPS, pdf: `${p}.idType` },
  { key: `${p}_idSeries`, label: 'Seria', w: 2, req: (d) => ['CI', 'BI'].includes(d[`${p}_idType`]), pdf: `${p}.idSeries`, hint: 'Ex.: MZ' },
  { key: `${p}_idNumber`, label: 'Numărul', w: 4, req: true, pdf: `${p}.idNumber`, hint: 'Ex.: 123456' },
  { key: `${p}_idIssuer`, label: 'Emis de', req: true, pdf: `${p}.idIssuer`, hint: 'Ex.: SPCLEP Iași' },
];
const createAddressQuestions = (p: string): Field[] => createAddressFields(p, {
  county: `${p}.county`, city: p === 'applicant' ? 'applicant.town' : `${p}.locality`, sector: `${p}.sector`, street: `${p}.street`,
  number: `${p}.number`, building: `${p}.building`, entrance: `${p}.entrance`, apartment: `${p}.apartment`,
});
const createContactFields = (p: string): Field[] => [
  { key: `${p}_phone`, label: 'Telefon', req: p === 'applicant', check: 'phone', tel: true, pdf: `${p}.phone`, ...(p === 'applicant' ? { auto: 'tel' } : {}) },
  { key: `${p}_email`, label: 'E-mail', check: 'email', pdf: `${p}.email`, ...(p === 'applicant' ? { auto: 'email' } : {}) },
  { key: `${p}_hasFax`, type: 'check', label: p === 'applicant' ? 'Am și fax' : 'Are și fax' },
  { key: `${p}_fax`, label: 'Fax', req: true, check: 'phone', tel: true, pdf: `${p}.fax`, show: (d) => Boolean(d[`${p}_hasFax`]) },
];

/** Applicant's address: the paper has separate rows for the town/commune and the village. */
const applicantAddress = createAddressQuestions('applicant').flatMap((f): Field[] => (f.key === 'applicant_city'
  ? [{ ...f, label: 'Municipiul, orașul sau comuna' }, { key: 'applicant_village', label: 'Satul', w: 3, pdf: 'applicant.village', hint: 'Doar dacă locuiți într-un sat.', show: (d) => !kit.isInBucharest('applicant')(d) }]
  : [f]));

const hasSameAddress: When = (d) => hasOtherParent(d) && Boolean(d.otherParent_sameAddress);
/** The other parent has a single row for the place, so the village and the commune share it. */
const otherParentAddress = mirrorFieldsFrom(hasSameAddress, 'applicant', /^otherParent/, createAddressQuestions('otherParent')).map((f): Field => (f.key === 'otherParent_city'
  ? { ...f, mirror: undefined, derive: { when: hasSameAddress, get: (d) =>
    [kit.isInBucharest('applicant')(d) ? '' : d.applicant_village, d.applicant_city].filter(Boolean).join(', ') || undefined } }
  : f));

const createChildStep = (i: number): Step => {
  const p = `child${i}`;
  const isDisabled: When = (d) => d[`${p}_disability`] === 'yes';
  return {
    group: 'Copilul', title: i === 1 ? 'Datele copilului' : `Datele copilului ${i}`, intro: 'Le găsiți în certificatul de naștere.', show: exists(i),
    sections: [{ fields: showOnlyWhen(exists(i), [
      { key: `${p}_lastName`, label: 'Nume', w: 3, req: true },
      { key: `${p}_firstName`, label: 'Prenume', w: 3, req: true },
      { key: `${p}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: `${p}.cnp` },
      { key: `${p}_idType`, label: 'Tipul actului', type: 'select', req: true, pdf: `${p}.idType`, groups: [['Cel mai des', [BIRTH_CERTIFICATE]], ...ID_GROUPS] },
      { key: `${p}_idSeries`, label: 'Seria', w: 2, pdf: `${p}.idSeries` },
      { key: `${p}_idNumber`, label: 'Numărul', w: 4, req: true, pdf: `${p}.idNumber` },
      { key: `${p}_role`, label: 'Ce sunteți pentru acest copil?', type: 'select', req: true, options: ROLES.map(([v, label]) => createOption(v, label, `${p}.role.${v}`)),
        derive: { when: (d) => !varies(d), get: (d) => (exists(i)(d) ? getRoleOf(d, i) : undefined) } },
      { key: `${p}_disability`, label: 'Copilul are certificat de handicap?', type: 'choice', req: true, options: createNoYesOptions(`${p}.disability.no`, `${p}.disability.yes`) },
      { key: `${p}_certificateNumber`, label: 'Numărul certificatului de handicap', w: 3, req: true, pdf: `${p}.certificateNumber`, show: isDisabled },
      { key: `${p}_certificateIssuer`, label: 'Certificat emis de', w: 3, req: true, pdf: `${p}.certificateIssuer`, show: isDisabled },
    ]).concat(createWrittenField(`${p}_name`, 'Numele și prenumele copilului', `${p}.name`, (d) => (exists(i)(d) ? getFullName(d, p) : undefined))) }],
  };
};

// The papers the form lists on page 3, in its order. Most follow from the answers.
const PAPERS: { key: string; label: string; when: When }[] = [
  { key: 'birthCertificate', label: 'Copia certificatului de naștere al copilului', when: (d) => Boolean(d.childCount && d.role) },
  { key: 'applicantId', label: 'Copia actului dvs. de identitate', when: (d) => Boolean(d.childCount && d.role) },
  { key: 'familyBooklet', label: 'Livretul de familie', when: (d) => hasChosen(d, 'extraPapers', 'familyBooklet') },
  { key: 'divorceRuling', label: 'Hotărârea judecătorească de încredințare a copilului în caz de divorț', when: combineConditions(isParent, (d) => hasChosen(d, 'extraPapers', 'divorceRuling')) },
  { key: 'preAdoptionRuling', label: 'Hotărârea judecătorească de încredințare în vederea adopției', when: isAny('preAdoption') },
  { key: 'adoptionRuling', label: 'Hotărârea judecătorească de încuviințare a adopției', when: isAny('adoptiveParent') },
  { key: 'placementRuling', label: 'Hotărârea instanței sau a comisiei pentru protecția copilului privind plasamentul', when: (d) => isInPlacement(d) && hasChosen(d, 'placementPaper', 'regular') },
  { key: 'emergencyPlacement', label: 'Dispoziția DGASPC sau hotărârea instanței privind plasamentul în regim de urgență', when: (d) => isInPlacement(d) && hasChosen(d, 'placementPaper', 'emergency') },
  { key: 'guardianshipRuling', label: 'Hotărârea judecătorească de instituire a tutelei (sau dispoziția autorității tutelare emisă până la 31 decembrie 2004)', when: isAny('guardian') },
  { key: 'curatorship', label: 'Dispoziția autorității tutelare de instituire a curatelei', when: isAny('curator') },
  { key: 'deathCertificate', label: 'Actul de deces al unuia dintre părinți', when: (d) => otherParentDied(d) || (!isParent(d) && hasChosen(d, 'extraPapers', 'deathCertificate')) },
  { key: 'disabilityCertificate', label: 'Certificatul de handicap al copilului', when: hasDisability },
];
const getPapers = (d: Data) => PAPERS.filter((p) => p.when(d)).map((p) => p.label);
/** Those known without asking about papers. */
const getDerivedPapers = (d: Data) => getPapers({ ...d, extraPapers: [], placementPaper: [] });

const isPaidByAccount: When = (d) => ['account', 'card'].includes(d.payment);
const createAccountFields = (kind: 'account' | 'card'): Field[] => [
  createWrittenField(`${kind}_iban`, 'IBAN', `payment.${kind}.iban`, (d) => (d.payment === kind ? d.iban : undefined), { check: 'iban' }),
  createWrittenField(`${kind}_bank`, 'Banca', `payment.${kind}.bank`, (d) => (d.payment === kind ? d.bank : undefined)),
];

const form: Form = {
  prepare: ['actul dvs. de identitate', 'certificatul de naștere al copilului', 'actul de identitate al celuilalt părinte, dacă există', 'IBAN-ul, dacă vreți banii în cont'],
  fileName: (d) => ['cerere-alocatie', d.applicant_lastName, d.applicant_firstName].filter(Boolean).join('-'),
  defaults: () => {
    const now = new Date();
    const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    return { ...Object.fromEntries(CHILDREN.map((i) => [`child${i}_idType`, 'CN'])), childCount: '1',
      applicant_idType: 'CI', otherParent_idType: 'CI', otherParent_sameAddress: true, signatureDate: today };
  },
  steps: [
    {
      group: 'Cererea', title: 'Pentru cine cereți alocația?',
      intro: 'Dacă cereți acum și indemnizația de creștere a copilului, folosiți cererea pentru indemnizație: alocația se bifează acolo.',
      sections: [{ fields: [
        { key: 'childCount', type: 'choice', label: 'Pentru câți copii?', req: true, options: CHILDREN.map((n) => createOption(String(n), String(n))) },
        { key: 'role', type: 'choice', label: 'Ce sunteți pentru copil?', req: true, options: [
          ...ROLES.map(([v, label]) => createOption(v, label)),
          { ...createOption('varies', 'Diferă de la un copil la altul'), show: (d) => countChildren(d) > 1 }] }] }],
    },
    { group: 'Despre dvs.', title: 'Datele din buletin', intro: 'Ale dvs., exact cum sunt scrise acolo.', sections: [{ fields: createIdentityFields('applicant') }] },
    { group: 'Despre dvs.', title: 'Unde locuiți?', intro: 'Adresa din buletin.', sections: [{ fields: applicantAddress }] },
    { group: 'Despre dvs.', title: 'Cum vă putem contacta?', intro: 'Instituția vă caută aici dacă lipsește ceva din dosar.', sections: [{ fields: createContactFields('applicant') }] },
    ...CHILDREN.map(createChildStep),
    {
      group: 'Celălalt părinte', title: 'Cine este celălalt părinte?', show: isParent,
      sections: [{ fields: showOnlyWhen(isParent, [
        { key: 'otherParent', type: 'choice', label: 'Copilul mai are un părinte în acte?', req: true, options: [
          createOption('yes', 'Da', undefined, 'Va semna și el cererea.'), createOption('deceased', 'Da, dar a decedat', undefined, 'Atașați actul de deces.'), createOption('no', 'Nu')] },
        ...showOnlyWhen(hasOtherParent, createIdentityFields('otherParent'))]) }],
    },
    {
      group: 'Celălalt părinte', title: 'Adresa și contactul celuilalt părinte', show: hasOtherParent,
      sections: [{ fields: [
        { key: 'otherParent_sameAddress', type: 'check', label: 'Are în buletin aceeași adresă ca mine', show: hasOtherParent },
        ...showOnlyWhen(hasOtherParent, otherParentAddress), ...showOnlyWhen(hasOtherParent, createContactFields('otherParent'))] }],
    },
    {
      group: 'Plata', title: 'Cum doriți să primiți banii?',
      sections: [{ fields: [
        { key: 'payment', type: 'choice', label: 'Doresc banii', req: true, options: [
          createOption('account', 'În cont personal', 'payment.account'), createOption('card', 'În cont de card', 'payment.card'), createOption('postal', 'Acasă, prin mandat poștal', 'payment.postal')] },
        ...showOnlyWhen(isPaidByAccount, [
          { key: 'iban', label: 'IBAN', req: true, check: 'iban', hint: 'Îl găsiți în aplicația băncii. Începe cu RO.', fills: (v: string) => ({ bank: getBankFromIban(v) }) },
          { key: 'bank', label: 'Banca', req: true }]),
        ...createAccountFields('account'), ...createAccountFields('card')] }],
    },
    {
      group: 'Actele', title: 'Ce alte acte puneți la dosar?',
      sections: [{ fields: [
        { key: 'papersNote', type: 'note', label: '', show: (d) => getDerivedPapers(d).length > 0,
          text: (d) => `Bifăm deja în cerere, din răspunsurile dvs.: ${getDerivedPapers(d).join('; ')}.` },
        { key: 'placementPaper', type: 'multi', label: 'Ce act aveți pentru plasament?', req: true, show: isInPlacement, options: [
          createOption('regular', 'Hotărâre de plasament', undefined, 'De la instanță sau de la comisia pentru protecția copilului.'),
          createOption('emergency', 'Act pentru plasament în regim de urgență', undefined, 'Dispoziție a DGASPC sau hotărâre a instanței.')] },
        { key: 'extraPapers', type: 'multi', label: 'Mai adăugați ceva din listă?', req: true, options: [
          { ...createOption('none', 'Nimic din listă'), exclusive: true },
          createOption('familyBooklet', 'Livretul de familie'),
          { ...createOption('divorceRuling', 'Hotărârea de încredințare a copilului, după divorț'), show: isParent },
          { ...createOption('deathCertificate', 'Actul de deces al unuia dintre părinți'), show: (d) => !isParent(d) }] },
        ...PAPERS.map((p) => createTickedField(p.key, p.label, p.when))] }],
    },
    {
      group: 'Gata', title: 'Descărcați cererea', final: true,
      sections: [{ title: 'Ultimul detaliu', fields: [
        { key: 'signatureDate', type: 'date', long: true, label: 'Data semnării', req: true, pdf: 'signature.date' }] }],
    },
  ],
  attachments: (d) => [
    ...getPapers(d),
    ...(hasOtherParent(d) ? ['Actul de identitate al celuilalt părinte (cerut de DAS Iași)'] : []),
    ...(isParent(d) ? ['Certificatul de căsătorie, dacă sunteți căsătoriți (cerut de DAS Iași)'] : []),
    ...(isPaidByAccount(d) ? ['Extrasul de cont'] : []),
    'Notificarea privind prelucrarea datelor personale (cerută de DAS Iași, formular separat de pe site-ul lor)',
  ],
  after: (d) => [
    'Tipăriți cererea și semnați-o la pagina 3.',
    ...(hasOtherParent(d) ? ['Celălalt părinte semnează și el, sub semnătura dvs.', 'Dacă nu sunteți căsătoriți, DAS Iași cere să fie prezenți ambii părinți la depunere.'] : []),
    'La depunere, DAS Iași cere actele și în original.',
    'Prin semnătură vă obligați să anunțați în 15 zile orice schimbare în situația copilului care poate duce la încetarea alocației.',
  ],
};

export default form;

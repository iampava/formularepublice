// State child allowance application.
// template.pdf is the official file without its 337,000 empty leftover objects (17 MB -> 0.25 MB); the pages are identical.
// `pdf` names refer to layout.json; `mirror` = take the answer from another question.

import * as kit from '@formulare/engine/kit';
import { BIRTH_CERTIFICATE, createAddressFields, isAlwaysTrue, combineConditions, getBankFromIban, hasChosen, mirrorFieldsFrom, createNoYesOptions, showOnlyWhen, createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, Option, Step, When } from '@formulare/engine/types';

/** The document types listed in the footnote of this form. */
const ROMANIAN_IDS = kit.ROMANIAN_IDS.filter((option) => ['CI', 'BI', 'CIP'].includes(option.value));
const FOREIGN_IDS = [createOption('LST', 'LST – legitimație de ședere temporară'), createOption('DI', 'DI – document de identitate')];
const ID_GROUPS: [string, Option[]][] = [['Cetățeni români', ROMANIAN_IDS], ['Cetățeni străini sau apatrizi', FOREIGN_IDS]];

const CHILDREN = [1, 2, 3, 4];

const ROLES: [string, string][] = [
  ['naturalParent', 'Părinte'], ['adoptiveParent', 'Părinte adoptiv'], ['guardian', 'Tutore'], ['curator', 'Curator'],
  ['placement', 'Persoană sau familie de plasament'], ['fosterCarer', 'Asistent maternal'],
  ['preAdoption', 'Persoană căreia i s-a încredințat copilul în vederea adopției'],
];
/** Still true if the count went back to 1 afterwards: the child's own screen then asks. */
const doesRoleVary: When = (answers) => answers.role === 'varies';
const isParent = hasAnyRole('naturalParent', 'adoptiveParent');
const isInPlacement = hasAnyRole('placement', 'fosterCarer');
const hasDisability: When = (answers) => CHILDREN.some((childNumber) => doesChildExist(childNumber)(answers) && answers[`child${childNumber}_disability`] === 'yes');
const hasOtherParent: When = (answers) => isParent(answers) && answers.otherParent === 'yes';
const isOtherParentDeceased: When = (answers) => isParent(answers) && answers.otherParent === 'deceased';

/** Applicant's address: the paper has separate rows for the town/commune and the village. */
const applicantAddressFields = createAddressQuestions('applicant').flatMap((field): Field[] => (field.key === 'applicant_city'
  ? [{ ...field, label: 'Municipiul, orașul sau comuna' }, { key: 'applicant_village', label: 'Satul', w: 3, pdf: 'applicant.village', hint: 'Doar dacă locuiți într-un sat.', show: (answers) => !kit.isInBucharest('applicant')(answers) }]
  : [field]));

const hasSameAddress: When = (answers) => hasOtherParent(answers) && Boolean(answers.otherParent_sameAddress);
/** The other parent has a single row for the place, so the village and the commune share it. */
const otherParentAddressFields = mirrorFieldsFrom(hasSameAddress, 'applicant', /^otherParent/, createAddressQuestions('otherParent')).map((field): Field => (field.key === 'otherParent_city'
  ? { ...field, mirror: undefined, derive: { when: hasSameAddress, get: (answers) =>
    [kit.isInBucharest('applicant')(answers) ? '' : answers.applicant_village, answers.applicant_city].filter(Boolean).join(', ') || undefined } }
  : field));

// The papers the form lists on page 3, in its order. Most follow from the answers.
const PAPERS: { key: string; label: string; when: When }[] = [
  { key: 'birthCertificate', label: 'Copia certificatului de naștere al copilului', when: (answers) => Boolean(answers.childCount && answers.role) },
  { key: 'applicantId', label: 'Copia actului dvs. de identitate', when: (answers) => Boolean(answers.childCount && answers.role) },
  { key: 'familyBooklet', label: 'Livretul de familie', when: (answers) => hasChosen(answers, 'extraPapers', 'familyBooklet') },
  { key: 'divorceRuling', label: 'Hotărârea judecătorească de încredințare a copilului în caz de divorț', when: combineConditions(isParent, (answers) => hasChosen(answers, 'extraPapers', 'divorceRuling')) },
  { key: 'preAdoptionRuling', label: 'Hotărârea judecătorească de încredințare în vederea adopției', when: hasAnyRole('preAdoption') },
  { key: 'adoptionRuling', label: 'Hotărârea judecătorească de încuviințare a adopției', when: hasAnyRole('adoptiveParent') },
  { key: 'placementRuling', label: 'Hotărârea instanței sau a comisiei pentru protecția copilului privind plasamentul', when: (answers) => isInPlacement(answers) && hasChosen(answers, 'placementPaper', 'regular') },
  { key: 'emergencyPlacement', label: 'Dispoziția DGASPC sau hotărârea instanței privind plasamentul în regim de urgență', when: (answers) => isInPlacement(answers) && hasChosen(answers, 'placementPaper', 'emergency') },
  { key: 'guardianshipRuling', label: 'Hotărârea judecătorească de instituire a tutelei (sau dispoziția autorității tutelare emisă până la 31 decembrie 2004)', when: hasAnyRole('guardian') },
  { key: 'curatorship', label: 'Dispoziția autorității tutelare de instituire a curatelei', when: hasAnyRole('curator') },
  { key: 'deathCertificate', label: 'Actul de deces al unuia dintre părinți', when: (answers) => isOtherParentDeceased(answers) || (!isParent(answers) && hasChosen(answers, 'extraPapers', 'deathCertificate')) },
  { key: 'disabilityCertificate', label: 'Certificatul de handicap al copilului', when: hasDisability },
];

const isPaidByAccount: When = (answers) => ['account', 'card'].includes(answers.payment);

const form: Form = {
  prepare: ['actul dvs. de identitate', 'certificatul de naștere al copilului', 'actul de identitate al celuilalt părinte, dacă există', 'IBAN-ul, dacă vreți banii în cont'],
  fileName: (answers) => ['cerere-alocatie', answers.applicant_lastName, answers.applicant_firstName].filter(Boolean).join('-'),
  defaults: () => {
    const now = new Date();
    const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    return { ...Object.fromEntries(CHILDREN.map((childNumber) => [`child${childNumber}_idType`, 'CN'])), childCount: '1',
      applicant_idType: 'CI', otherParent_idType: 'CI', otherParent_sameAddress: true, signatureDate: today };
  },
  steps: [
    {
      group: 'Cererea', title: 'Pentru cine cereți alocația?',
      intro: 'Dacă cereți acum și indemnizația de creștere a copilului, folosiți cererea pentru indemnizație: alocația se bifează acolo.',
      sections: [{ fields: [
        { key: 'childCount', type: 'choice', label: 'Pentru câți copii?', req: true, options: CHILDREN.map((count) => createOption(String(count), String(count))) },
        { key: 'role', type: 'choice', label: 'Ce sunteți pentru copil?', req: true, options: [
          ...ROLES.map(([roleValue, label]) => createOption(roleValue, label)),
          { ...createOption('varies', 'Diferă de la un copil la altul'), show: (answers) => countChildren(answers) > 1 }] }] }],
    },
    { group: 'Despre dvs.', title: 'Datele din buletin', intro: 'Ale dvs., exact cum sunt scrise acolo.', sections: [{ fields: createIdentityFields('applicant') }] },
    { group: 'Despre dvs.', title: 'Unde locuiți?', intro: 'Adresa din buletin.', sections: [{ fields: applicantAddressFields }] },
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
        ...showOnlyWhen(hasOtherParent, otherParentAddressFields), ...showOnlyWhen(hasOtherParent, createContactFields('otherParent'))] }],
    },
    {
      group: 'Plata', title: 'Cum doriți să primiți banii?',
      sections: [{ fields: [
        { key: 'payment', type: 'choice', label: 'Doresc banii', req: true, options: [
          createOption('account', 'În cont personal', 'payment.account'), createOption('card', 'În cont de card', 'payment.card'), createOption('postal', 'Acasă, prin mandat poștal', 'payment.postal')] },
        ...showOnlyWhen(isPaidByAccount, [
          { key: 'iban', label: 'IBAN', req: true, check: 'iban', hint: 'Îl găsiți în aplicația băncii. Începe cu RO.', fills: (typedIban: string) => ({ bank: getBankFromIban(typedIban) }) },
          { key: 'bank', label: 'Banca', req: true }]),
        ...createAccountFields('account'), ...createAccountFields('card')] }],
    },
    {
      group: 'Actele', title: 'Ce alte acte puneți la dosar?',
      sections: [{ fields: [
        { key: 'papersNote', type: 'note', label: '', show: (answers) => getDerivedPapers(answers).length > 0,
          text: (answers) => `Bifăm deja în cerere, din răspunsurile dvs.: ${getDerivedPapers(answers).join('; ')}.` },
        { key: 'placementPaper', type: 'multi', label: 'Ce act aveți pentru plasament?', req: true, show: isInPlacement, options: [
          createOption('regular', 'Hotărâre de plasament', undefined, 'De la instanță sau de la comisia pentru protecția copilului.'),
          createOption('emergency', 'Act pentru plasament în regim de urgență', undefined, 'Dispoziție a DGASPC sau hotărâre a instanței.')] },
        { key: 'extraPapers', type: 'multi', label: 'Mai adăugați ceva din listă?', req: true, options: [
          { ...createOption('none', 'Nimic din listă'), exclusive: true },
          createOption('familyBooklet', 'Livretul de familie'),
          { ...createOption('divorceRuling', 'Hotărârea de încredințare a copilului, după divorț'), show: isParent },
          { ...createOption('deathCertificate', 'Actul de deces al unuia dintre părinți'), show: (answers) => !isParent(answers) }] },
        ...PAPERS.map((paper) => createTickedField(paper.key, paper.label, paper.when))] }],
    },
    {
      group: 'Gata', title: 'Descărcați cererea', final: true,
      sections: [{ title: 'Ultimul detaliu', fields: [
        { key: 'signatureDate', type: 'date', long: true, label: 'Data semnării', req: true, pdf: 'signature.date' }] }],
    },
  ],
  attachments: (answers) => [
    ...getPapers(answers),
    ...(hasOtherParent(answers) ? ['Actul de identitate al celuilalt părinte (cerut de DAS Iași)'] : []),
    ...(isParent(answers) ? ['Certificatul de căsătorie, dacă sunteți căsătoriți (cerut de DAS Iași)'] : []),
    ...(isPaidByAccount(answers) ? ['Extrasul de cont'] : []),
    'Notificarea privind prelucrarea datelor personale (cerută de DAS Iași, formular separat de pe site-ul lor)',
  ],
  after: (answers) => [
    'Tipăriți cererea și semnați-o la pagina 3.',
    ...(hasOtherParent(answers) ? ['Celălalt părinte semnează și el, sub semnătura dvs.', 'Dacă nu sunteți căsătoriți, DAS Iași cere să fie prezenți ambii părinți la depunere.'] : []),
    'La depunere, DAS Iași cere actele și în original.',
    'Prin semnătură vă obligați să anunțați în 15 zile orice schimbare în situația copilului care poate duce la încetarea alocației.',
  ],
};

export default form;

function countChildren(answers: Data) {
  return Number(answers.childCount || 0);
}

/**
 * Creates the condition "this child is part of the application"; the first child always is.
 */
function doesChildExist(
  /** Which child, from 1 to 4. */
  childNumber: number,
): When {
  return (answers) => childNumber <= Math.max(1, countChildren(answers));
}

/**
 * Gets what the applicant is for a child: the common answer, or the child's own when it differs between children.
 */
function getRoleForChild(
  /** The user's answers. */
  answers: Data,
  /** Which child, from 1 to 4. */
  childNumber: number,
): string | undefined {
  return doesRoleVary(answers) ? answers[`child${childNumber}_role`] : answers.role;
}

/**
 * Creates the condition "the applicant is any of these for at least one child".
 */
function hasAnyRole(
  /** Values of `ROLES` that make the condition true. */
  ...roles: string[]
): When {
  return (answers) => CHILDREN.some((childNumber) => doesChildExist(childNumber)(answers) && roles.includes(getRoleForChild(answers, childNumber) ?? ''));
}

/**
 * Joins a person's surname and first name, or gives nothing when both are empty.
 */
function getFullName(
  /** The user's answers. */
  answers: Data,
  /** Prefix of the keys, naming the person (e.g. `child1`). */
  person: string,
) {
  return [answers[`${person}_lastName`], answers[`${person}_firstName`]].filter(Boolean).join(' ') || undefined;
}

/**
 * Suggests the applicant's surname for the children they are a parent of: they usually share it.
 */
function suggestChildSurnames(
  /** The surname the applicant typed. */
  surname: string,
  /** The user's answers. */
  answers: Data,
): Record<string, string> {
  return Object.fromEntries(CHILDREN.filter((childNumber) => ['naturalParent', 'adoptiveParent'].includes(getRoleForChild(answers, childNumber) ?? '')).map((childNumber) => [`child${childNumber}_lastName`, surname]));
}

/**
 * Creates an answer that is only written on the PDF, never asked.
 */
function createWrittenField(
  /** Key of the answer. */
  key: string,
  /** Label of the answer. */
  label: string,
  /** Name of the PDF field it is written to. */
  pdf: string,
  /** Works out the text from the user's answers. */
  get: (answers: Data) => string | undefined,
  /** Other properties of the field, such as a check. */
  extraProperties: Partial<Field> = {},
): Field {
  return { key, label, pdf, derive: { when: isAlwaysTrue, get }, ...extraProperties };
}

/**
 * Creates a hidden answer that ticks a paper in the list of attachments.
 */
function createTickedField(
  /** Key of the paper, also naming its check box. */
  key: string,
  /** Label of the paper. */
  label: string,
  /** When the paper is attached. */
  when: When,
): Field {
  return { key: `attached_${key}`, label, type: 'choice', options: [createOption('yes', 'Da', `attached.${key}`)], derive: { when: isAlwaysTrue, get: (answers) => (when(answers) ? 'yes' : undefined) } };
}

/**
 * Creates the name and identity card questions of an adult.
 */
function createIdentityFields(
  /** Prefix of the keys, naming the person (e.g. `applicant`). */
  person: string,
): Field[] {
  return [
    { key: `${person}_lastName`, label: 'Nume', w: 3, req: true, pdf: `${person}.lastName`, ...(person === 'applicant' ? { auto: 'family-name', fills: suggestChildSurnames } : {}) },
    { key: `${person}_firstName`, label: 'Prenume', w: 3, req: true, pdf: `${person}.firstName`, ...(person === 'applicant' ? { auto: 'given-name' } : {}) },
    { key: `${person}_cnp`, label: 'CNP', req: (answers) => !['LST', 'DI'].includes(answers[`${person}_idType`]), check: 'cnp', numeric: true, pdf: `${person}.cnp` },
    { key: `${person}_idType`, label: 'Tipul actului', type: 'select', req: true, groups: ID_GROUPS, pdf: `${person}.idType` },
    { key: `${person}_idSeries`, label: 'Seria', w: 2, req: (answers) => ['CI', 'BI'].includes(answers[`${person}_idType`]), pdf: `${person}.idSeries`, hint: 'Ex.: MZ' },
    { key: `${person}_idNumber`, label: 'Numărul', w: 4, req: true, pdf: `${person}.idNumber`, hint: 'Ex.: 123456' },
    { key: `${person}_idIssuer`, label: 'Emis de', req: true, pdf: `${person}.idIssuer`, hint: 'Ex.: SPCLEP Iași' },
  ];
}

function createAddressQuestions(person: string): Field[] {
  return createAddressFields(person, {
    county: `${person}.county`, city: person === 'applicant' ? 'applicant.town' : `${person}.locality`, sector: `${person}.sector`, street: `${person}.street`,
    number: `${person}.number`, building: `${person}.building`, entrance: `${person}.entrance`, apartment: `${person}.apartment`,
  });
}

function createContactFields(person: string): Field[] {
  return [
    { key: `${person}_phone`, label: 'Telefon', req: person === 'applicant', check: 'phone', tel: true, pdf: `${person}.phone`, ...(person === 'applicant' ? { auto: 'tel' } : {}) },
    { key: `${person}_email`, label: 'E-mail', check: 'email', pdf: `${person}.email`, ...(person === 'applicant' ? { auto: 'email' } : {}) },
    { key: `${person}_hasFax`, type: 'check', label: person === 'applicant' ? 'Am și fax' : 'Are și fax' },
    { key: `${person}_fax`, label: 'Fax', req: true, check: 'phone', tel: true, pdf: `${person}.fax`, show: (answers) => Boolean(answers[`${person}_hasFax`]) },
  ];
}

/**
 * Creates the step asking for one child's details.
 */
function createChildStep(
  /** Which child, from 1 to 4. */
  childNumber: number,
): Step {
  const childKey = `child${childNumber}`;
  const isDisabled: When = (answers) => answers[`${childKey}_disability`] === 'yes';
  return {
    group: 'Copilul', title: childNumber === 1 ? 'Datele copilului' : `Datele copilului ${childNumber}`, intro: 'Le găsiți în certificatul de naștere.', show: doesChildExist(childNumber),
    sections: [{ fields: showOnlyWhen(doesChildExist(childNumber), [
      { key: `${childKey}_lastName`, label: 'Nume', w: 3, req: true },
      { key: `${childKey}_firstName`, label: 'Prenume', w: 3, req: true },
      { key: `${childKey}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: `${childKey}.cnp` },
      { key: `${childKey}_idType`, label: 'Tipul actului', type: 'select', req: true, pdf: `${childKey}.idType`, groups: [['Cel mai des', [BIRTH_CERTIFICATE]], ...ID_GROUPS] },
      { key: `${childKey}_idSeries`, label: 'Seria', w: 2, pdf: `${childKey}.idSeries` },
      { key: `${childKey}_idNumber`, label: 'Numărul', w: 4, req: true, pdf: `${childKey}.idNumber` },
      { key: `${childKey}_role`, label: 'Ce sunteți pentru acest copil?', type: 'select', req: true, options: ROLES.map(([roleValue, label]) => createOption(roleValue, label, `${childKey}.role.${roleValue}`)),
        derive: { when: (answers) => !doesRoleVary(answers), get: (answers) => (doesChildExist(childNumber)(answers) ? getRoleForChild(answers, childNumber) : undefined) } },
      { key: `${childKey}_disability`, label: 'Copilul are certificat de handicap?', type: 'choice', req: true, options: createNoYesOptions(`${childKey}.disability.no`, `${childKey}.disability.yes`) },
      { key: `${childKey}_certificateNumber`, label: 'Numărul certificatului de handicap', w: 3, req: true, pdf: `${childKey}.certificateNumber`, show: isDisabled },
      { key: `${childKey}_certificateIssuer`, label: 'Certificat emis de', w: 3, req: true, pdf: `${childKey}.certificateIssuer`, show: isDisabled },
    ]).concat(createWrittenField(`${childKey}_name`, 'Numele și prenumele copilului', `${childKey}.name`, (answers) => (doesChildExist(childNumber)(answers) ? getFullName(answers, childKey) : undefined))) }],
  };
}

function getPapers(answers: Data) {
  return PAPERS.filter((paper) => paper.when(answers)).map((paper) => paper.label);
}

/**
 * Gets the papers known without asking about papers.
 */
function getDerivedPapers(
  /** The user's answers. */
  answers: Data,
) {
  return getPapers({ ...answers, extraPapers: [], placementPaper: [] });
}

/**
 * Creates the hidden IBAN and bank answers written under one kind of account.
 */
function createAccountFields(
  /** The kind of account they are written under. */
  accountKind: 'account' | 'card',
): Field[] {
  return [
    createWrittenField(`${accountKind}_iban`, 'IBAN', `payment.${accountKind}.iban`, (answers) => (answers.payment === accountKind ? answers.iban : undefined), { check: 'iban' }),
    createWrittenField(`${accountKind}_bank`, 'Banca', `payment.${accountKind}.bank`, (answers) => (answers.payment === accountKind ? answers.bank : undefined)),
  ];
}

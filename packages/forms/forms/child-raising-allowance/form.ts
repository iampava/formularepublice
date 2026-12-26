// Definition of the form: questions, when they are asked, and the PDF field each answer goes to.
// `pdf` names refer to layout.json. `mirror` = take the answer from another question.

import { validateCnp } from '@formulare/engine/validators';
import * as kit from '@formulare/engine/kit';
import { ROMANIAN_IDS, FOREIGN_IDS, BIRTH_CERTIFICATE, createAddressFields, isAlwaysTrue, combineConditions, getBankFromIban, hasChosen, mirrorFieldsFrom, showOnlyWhen } from '@formulare/engine/kit';
import type { Data, Field, Form, Option, Step, When } from '@formulare/engine/types';
import { compareText } from '@formulare/engine/sorting';

const ASSIMILATED_PERIODS = [
  'Indemnizație de șomaj sau stagiu de cotizare în concedieri colective',
  'În evidența AJOFM/AMOFM, în vederea acordării șomajului',
  'Concedii și indemnizații de asigurări sociale de sănătate (OUG 158/2005)',
  'Concedii medicale pentru accidente de muncă sau boli profesionale (Legea 346/2002)',
  'Pensie de invaliditate',
  'Întreruperea temporară a activității din inițiativa angajatorului',
  'Concediu și indemnizație lunară pentru creșterea copilului',
  'Concediu și indemnizație pentru copilul cu handicap',
  'Concediu fără plată pentru creșterea copilului',
  'Cel mult 3 luni între două contracte de muncă pe durată determinată',
  'Însoțirea soțului/soției în misiune permanentă în străinătate',
  'Serviciu militar voluntar, concentrare, mobilizare sau prizonierat',
  'Cursuri de zi: preuniversitar, universitar, master sau postuniversitar',
  'Doctorand',
  'Între două forme de învățământ preuniversitar, în același an',
  'Între absolvirea liceului și începerea facultății, în același an',
  'Între două forme de învățământ universitar, în același an',
  'Între studii universitare/master și o altă formă universitară, în același an',
  'Între două forme de învățământ postuniversitar, în același an',
  '60 de zile de la finalizarea studiilor, în vederea angajării sau șomajului',
  'Concediu fără plată pentru formare profesională',
  'Între absolvirea medicinei și începerea primului rezidențiat',
  'Indemnizație acordată în contextul COVID-19 (OUG 30/2020, OUG 132/2020)',
].map((label, periodIndex) => {
  const code = String(periodIndex + 1).padStart(2, '0');
  return createOption(code, `${code} – ${label}`);
});

const isSelf: When = (answers) => answers.applyingAs === 'self';
const isNotSelf: When = (answers) => Boolean(answers.applyingAs) && !isSelf(answers);
/**
 * Chapter C is only for applicants acting for someone else, unless the user asks for a copy of A. Page 1 can be read
 * the other way, but DAS (social assistance) confirmed in December 2026 that chapter A is enough.
 */
const isCopiedToC: When = (answers) => isSelf(answers) && Boolean(answers.copyToChapterC);
const doesPartnerDeclare: When = (answers) => answers.partnerDeclares === 'yes';

const PAST_BENEFITS = [
  { k: 'maternity', box: 84, t: 98, label: 'Indemnizație de maternitate' },
  { k: 'childRaising', box: 85, t: 100, label: 'Indemnizație de creștere a copilului' },
  { k: 'insertion', box: 86, t: 102, label: 'Stimulent lunar / de inserție' },
  { k: 'monthly', box: 87, t: 104, label: 'Indemnizație lunară' },
  { k: 'support', box: 88, t: 106, label: 'Sprijin lunar' },
];

const form: Form = {
  prepare: ['actul dvs. de identitate', 'certificatul de naștere al copilului', 'IBAN-ul, dacă vreți banii în cont', 'actul de identitate al celuilalt părinte, dacă dă și el declarația'],
  fileName: (answers) => ['cerere-indemnizatie', answers.applicant_lastName, answers.applicant_firstName].filter(Boolean).join('-'),
  defaults: () => {
    const now = new Date();
    const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const children = Object.fromEntries([1, 2, 3, 4].flatMap((childNumber) => [[`child${childNumber}_idType`, 'CN'], [`child${childNumber}_relation`, 'parent']]));
    return { ...children, applicant_citizenship: 'ro', applicant_idType: 'CI', applicant_same: true, beneficiary_citizenship: 'ro', beneficiary_idType: 'CI', beneficiary_same: true, partner_citizenship: 'ro', partner_idType: 'CI',
      partner_sameAsApplicant: true, partner_same: true, childCount: '1', accountIsMine: true, signedOn: today };
  },
  steps: [
    {
      group: 'Despre dvs.', title: 'Pentru cine depuneți cererea?',
      sections: [{ fields: [
        { key: 'applyingAs', type: 'choice', label: 'Depun cererea', req: true, options: [
          createOption('self', 'Pentru mine', 5, 'Eu voi primi indemnizația. Formularul spune „persoană îndreptățită”.'),
          createOption('representative', 'Pentru altcineva, ca reprezentant legal', 6),
          createOption('proxy', 'Pentru altcineva, ca mandatar', 7, 'Am împuternicire să depun cererea.')] }] }],
    },
    {
      group: 'Despre dvs.', title: 'Cum vă numiți?', intro: 'Exact ca în buletin.',
      sections: [{ fields: createIdentityFields('applicant', 1, [1, 2], { page: 0, x: 350, y: 461, w: 164 }) }], // no PDF input for this dotted line
    },
    {
      group: 'Despre dvs.', title: 'Datele din buletin',
      sections: [{ fields: createIdCardFields('applicant', 3) }],
    },
    {
      group: 'Despre dvs.', title: 'Unde locuiți?', intro: 'Adresa din buletin.',
      sections: [
        { fields: [...createAddressQuestions('applicantId', 9), { key: 'applicant_same', type: 'check', label: 'Locuiesc și primesc corespondența la această adresă' }] },
        { title: 'Adresa la care locuiți sau primiți corespondența', fields: mirrorFieldsFrom((answers) => answers.applicant_same, 'applicantId', /^applicantHome/, createAddressQuestions('applicantHome', 19, [152, 153])) },
      ],
    },
    {
      group: 'Despre dvs.', title: 'Cum vă putem contacta?', intro: 'Instituția vă caută aici dacă lipsește ceva din dosar.',
      sections: [{ fields: [...createContactFields('applicant', 25), ...createMoreContactFields('applicant', 25),
        // Applying for yourself: asked in "Situații mai rare".
        { key: 'applicant_abroad', label: 'Locuiți de obicei în afara României?', type: 'choice', req: true, show: isNotSelf, options: createNoYesOptions(3, 4),
          derive: { when: (answers) => !isNotSelf(answers), get: (answers) => (answers.rare?.length ? (hasChosen(answers, 'rare', 'livesAbroad') ? 'yes' : 'no') : undefined) } },
        ...showOnlyWhen(isNotSelf, createAbroadPlaceFields('applicantAway', 17, (answers) => answers.applicant_abroad === 'yes')).map((field) => ({ ...field, pdf: undefined }))] }],
    },

    {
      group: 'Persoana reprezentată', title: 'Cum se numește persoana pe care o reprezentați?', intro: 'Persoana care va primi indemnizația, exact ca în actul de identitate.', show: isNotSelf,
      sections: [{ fields: createChapterCFields(createIdentityFields('beneficiary', 29, [8, 9], getTextName(31))) }],
    },
    { group: 'Persoana reprezentată', title: 'Actul ei de identitate', show: isNotSelf, sections: [{ fields: createChapterCFields(createIdCardFields('beneficiary', 32)) }] },
    {
      group: 'Persoana reprezentată', title: 'Unde locuiește?', intro: 'Adresa din actul de identitate.', show: isNotSelf,
      sections: [
        { fields: [...createChapterCFields(createAddressQuestions('beneficiaryId', 38)), { key: 'beneficiary_same', type: 'check', show: isNotSelf, label: 'Locuiește și primește corespondența la această adresă' }] },
        { title: 'Adresa la care locuiește sau primește corespondența', fields: createAddressQuestions('beneficiaryHome', 48).map((field) => ({ ...field,
          show: field.show ? combineConditions(isNotSelf, field.show) : isNotSelf,
          // Copy of the applicant's A4, or this person's own C2 when both addresses match.
          mirror: { when: (answers: Data) => isCopiedToC(answers) || (isNotSelf(answers) && answers.beneficiary_same), key: (answers: Data) => field.key.replace('beneficiaryHome', isCopiedToC(answers) ? 'applicantHome' : 'beneficiaryId') } })) },
      ],
    },
    {
      group: 'Persoana reprezentată', title: 'Contact și studii', show: isNotSelf,
      sections: [{ fields: [
        ...createChapterCFields([...createContactFields('beneficiary', 56), ...createMoreContactFields('beneficiary', 56)]),
        { ...createEducationField('education', 'Ultimele studii absolvite', isNotSelf, [12, 13, 14, 15]), mirror: { when: isCopiedToC, key: 'education_copy' } },
        { key: 'beneficiary_disability', type: 'choice', label: 'Este persoană cu dizabilitate?', req: true, show: isNotSelf, options: createNoYesOptions(16, 17), mirror: { when: isCopiedToC, key: 'disability_copy' } }] }],
    },

    {
      group: 'Copilul', title: 'Ce doriți să cereți?', intro: 'Puteți alege mai multe.',
      sections: [{ fields: [
        { key: 'benefits', type: 'multi', label: 'Cer', req: true, options: [
          createOption('until2', 'Indemnizația de creștere a copilului, până la 2 ani', 41),
          createOption('stateAllowance', 'Alocația de stat pentru copii', 48, 'Se poate cere odată cu indemnizația, în aceeași cerere.'),
          createOption('insertion', 'Stimulentul de inserție', 43),
          createOption('until3', 'Indemnizația de creștere, până la 3 ani', 42, 'Pentru copilul cu dizabilitate.'),
          createOption('monthly3to7', 'Indemnizația lunară, între 3 și 7 ani', 44, 'Pentru copilul cu dizabilitate.'),
          createOption('reducedHours', 'Indemnizația lunară pentru program de lucru redus', 45),
          createOption('support0to3', 'Sprijinul lunar pentru îngrijire, 0 – 3(2) ani', 46),
          createOption('support3to7', 'Sprijinul lunar pentru îngrijire, 3(2) – 7 ani', 47)] },
        { key: 'childCount', type: 'choice', label: 'Pentru câți copii?', req: true, options: ['1', '2', '3', '4'].map((count) => createOption(count, count)) }] }],
    },
    createChildStep(1), createChildStep(2), createChildStep(3), createChildStep(4),

    {
      group: 'Munca', title: 'Cu ce vă ocupați?', intro: 'Dacă depuneți cererea pentru altcineva, răspundeți pentru acea persoană.',
      sections: [{ fields: [
        { key: 'occupation', type: 'multi', label: 'Bifați tot ce se potrivește', req: true, options: [
          createOption('employee', 'Salariat', 22), createOption('selfEmployed', 'Independent', 21), createOption('student', 'Student', 19), createOption('pupil', 'Elev', 18),
          createOption('unemployed', 'Șomer', 23), createOption('homemaker', 'Casnic(ă)', 27), createOption('noJob', 'Fără loc de muncă', 26), createOption('farmer', 'Lucrător agricol', 20),
          createOption('casual', 'Lucrător ocazional', 24), createOption('pensioner', 'Pensionar', 25), createOption('other', 'Altceva', 28)] },
        { key: 'occupationOther', label: 'Ce anume?', req: true, pdf: getTextName(60), show: (answers) => hasChosen(answers, 'occupation', 'other') }] }],
    },
    {
      group: 'Munca', title: 'Înainte de nașterea copilului', intro: 'De aceste răspunsuri depinde dreptul la indemnizație.',
      sections: [
        { fields: [createWindowNote('n1'), ...createWorkedFields('work', [31, 32, 33, 34], 61),
          { key: 'income', type: 'multi', label: 'Ce venituri au fost în cele 12 luni?', req: true, show: (answers) => answers.work_worked === 'yes', options: [
            createOption('salary', 'Salariu', 35, 'Sau venituri asimilate salariilor.'), createOption('selfEmployment', 'Activități independente', 36, 'De exemplu PFA.'),
            createOption('farming', 'Agricultură, silvicultură, piscicultură', 37), createOption('assimilated', 'Venituri din perioade asimilate', 38)] }] },
        { fields: createAssimilatedFields('work', [39, 40], 65, 2) },
      ],
    },

    {
      group: 'Situații mai rare', title: 'Se aplică ceva din lista de mai jos?', intro: 'Pentru cei mai mulți răspunsul este „Nimic din listă”. Dacă depuneți cererea pentru altcineva, răspundeți pentru acea persoană.',
      sections: [
        { fields: [
          { key: 'rare', type: 'multi', label: 'Persoana care va primi indemnizația', req: true, options: [
            { ...createOption('none', 'Nimic din listă'), exclusive: true },
            createOption('received', 'A mai primit indemnizații pentru copii', undefined, 'Maternitate, creșterea copilului, stimulent, sprijin lunar.'),
            createOption('livesAbroad', 'Locuiește de obicei în afara României'),
            createOption('worksAbroad', 'Lucrează în afara României'),
            createOption('personalAssistant', 'Este asistent personal', undefined, 'Al unei persoane cu handicap grav.'),
            createOption('article42', 'Primește indemnizația de la art. 42 din Legea 448/2006', undefined, 'Se acordă în locul unui asistent personal.')] },
          createFieldFromList('beneficiary_abroad', 'Reședința în străinătate', 'rare', 'livesAbroad', 10, 11, (answers) => isNotSelf(answers) || isCopiedToC(answers)),
          createFieldFromList('worksAbroad', 'Lucrează în străinătate', 'rare', 'worksAbroad', 29, 30),
          createFieldFromList('personalAssistant', 'Asistent personal', 'rare', 'personalAssistant', 91, 90),
          createFieldFromList('article42', 'Indemnizația art. 42', 'rare', 'article42', 93, 92),
          ...createAbroadPlaceFields('abroadHome', 0, (answers) => hasChosen(answers, 'rare', 'livesAbroad')).map((field) => ({ ...field, pdf: undefined })),
          { key: 'pastBenefits', type: 'multi', label: 'Ce a mai primit?', req: true, show: (answers) => hasChosen(answers, 'rare', 'received'), options: PAST_BENEFITS.map((benefit) => createOption(benefit.k, benefit.label, benefit.box)) },
          ...PAST_BENEFITS.flatMap((benefit) => showOnlyWhen((answers) => hasChosen(answers, 'rare', 'received') && hasChosen(answers, 'pastBenefits', benefit.k), [
            { key: `past_${benefit.k}_t`, type: 'heading', label: benefit.label }, ...createPeriodFields(`past_${benefit.k}`, benefit.t, benefit.t + 1)])),
          { key: 'noPastBenefits', label: 'Fără beneficii anterioare', type: 'choice', options: [createOption('no', 'Nu', 89)],
            derive: { when: isAlwaysTrue, get: (answers) => (answers.rare?.length && !hasChosen(answers, 'rare', 'received') ? 'no' : undefined) } },
          // Where on paper the address abroad goes: A3 for the applicant, C3 for the person they act for.
          ...(['City', 'Country'] as const).flatMap((part, partIndex): Field[] => [
            { key: `applicant_abroad${part}`, label: 'Reședința în străinătate (A3)', pdf: getTextName(17 + partIndex), derive: { when: isAlwaysTrue, get: (answers) =>
              (isSelf(answers) ? (hasChosen(answers, 'rare', 'livesAbroad') ? answers[`abroadHome_abroad${part}`] : undefined) : answers.applicant_abroad === 'yes' ? answers[`applicantAway_abroad${part}`] : undefined) } },
            { key: `beneficiary_abroad${part}`, label: 'Reședința în străinătate (C3)', pdf: getTextName(46 + partIndex), derive: { when: isAlwaysTrue, get: (answers) =>
              ((isNotSelf(answers) || isCopiedToC(answers)) && hasChosen(answers, 'rare', 'livesAbroad') ? answers[`abroadHome_abroad${part}`] : undefined) } }]),
        ] },
      ],
    },

    {
      group: 'Plata', title: 'Cum doriți să primiți banii?',
      sections: [{ fields: [
        { key: 'paymentMethod', type: 'choice', label: 'Doresc banii', req: true, options: [createOption('account', 'În cont bancar', 82), createOption('post', 'Prin mandat poștal', 81), createOption('other', 'Altfel', 83)] },
        ...showOnlyWhen((answers) => answers.paymentMethod === 'account', [
          { key: 'iban', label: 'IBAN', req: true, check: 'iban', pdf: getTextName(96), hint: 'Îl găsiți în aplicația băncii. Începe cu RO.',
            fills: (typedIban: string) => ({ bank: getBankFromIban(typedIban) }) },
          { key: 'bank', label: 'Banca', req: true, pdf: getTextName(97) },
          { key: 'accountIsMine', type: 'check', label: 'Contul este pe numele meu' },
          { key: 'accountHolder', label: 'Pe numele cui este contul?', req: true, pdf: getTextName(95),
            derive: { when: (answers: Data) => answers.paymentMethod === 'account' && answers.accountIsMine, get: (answers: Data) => [answers.applicant_lastName, answers.applicant_firstName].filter(Boolean).join(' ') || undefined } }]),
        // The template has no input for this dotted line, so its position is given directly.
        { key: 'paymentOther', label: 'Cum anume?', req: true, show: (answers) => answers.paymentMethod === 'other', pdf: { page: 3, x: 94, y: 719, w: 392 } }] }],
    },

    {
      group: 'Celălalt părinte', title: 'Declarația celuilalt părinte',
      intro: 'Formularul are o pagină pentru soțul sau soția persoanei care primește indemnizația.',
      sections: [{ fields: [
        { key: 'partnerDeclares', type: 'choice', label: 'Completați și această pagină?', req: true, options: [createOption('yes', 'Da'), createOption('no', 'Nu', undefined, 'Pagina rămâne goală.')] },
        ...showOnlyWhen(doesPartnerDeclare, createIdentityFields('partner', 109, [94, 95], getTextName(111)))] }],
    },
    { group: 'Celălalt părinte', title: 'Buletinul celuilalt părinte', show: doesPartnerDeclare, sections: [{ fields: showOnlyWhen(doesPartnerDeclare, createIdCardFields('partner', 112)) }] },
    {
      group: 'Celălalt părinte', title: 'Adresă și contact', show: doesPartnerDeclare,
      sections: [
        { fields: [
          { key: 'partner_sameAsApplicant', type: 'check', show: doesPartnerDeclare, label: 'Are în buletin aceeași adresă ca mine' },
          ...showOnlyWhen(doesPartnerDeclare, mirrorFieldsFrom((answers) => doesPartnerDeclare(answers) && answers.partner_sameAsApplicant, 'applicantId', /^partnerId/, createAddressQuestions('partnerId', 118))),
          { key: 'partner_same', type: 'check', show: doesPartnerDeclare, label: 'Locuiește la adresa din buletin' }] },
        { title: 'Adresa la care locuiește sau primește corespondența', fields: showOnlyWhen(doesPartnerDeclare, mirrorFieldsFrom((answers) => doesPartnerDeclare(answers) && answers.partner_same, 'partnerId', /^partnerHome/, createAddressQuestions('partnerHome', 126))) },
        { fields: showOnlyWhen(doesPartnerDeclare, [...createContactFields('partner', 134), ...createMoreContactFields('partner', 134)]) },
      ],
    },
    {
      group: 'Celălalt părinte', title: 'Munca celuilalt părinte', show: doesPartnerDeclare,
      sections: [
        { fields: showOnlyWhen(doesPartnerDeclare, [
          { key: 'partner_rare', type: 'multi', label: 'Se aplică ceva din lista de mai jos?', req: true, options: [
            { ...createOption('none', 'Nimic din listă'), exclusive: true },
            createOption('livesAbroad', 'Locuiește de obicei în afara României'), createOption('worksAbroad', 'Lucrează în afara României'),
            createOption('receivesBenefit', 'Primește indemnizație pentru creșterea copilului sau stimulent')] },
          createWindowNote('n2'), ...createWorkedFields('partner', [100, 101, 102, 103], 138)]) },
        { fields: [...showOnlyWhen(doesPartnerDeclare, createAssimilatedFields('partner', [104, 105], 142, 3)),
          createFieldFromList('partner_abroad', 'Reședința în străinătate', 'partner_rare', 'livesAbroad', 96, 97, doesPartnerDeclare),
          createFieldFromList('partner_worksAbroad', 'Lucrează în străinătate', 'partner_rare', 'worksAbroad', 98, 99, doesPartnerDeclare),
          createFieldFromList('partner_receivesBenefit', 'Primește indemnizație', 'partner_rare', 'receivesBenefit', 106, 107, doesPartnerDeclare)] },
      ],
    },

    {
      group: 'Gata', title: 'Descărcați cererea', final: true,
      sections: [{ title: 'Ultimele detalii', fields: [
        { key: 'signedOn', type: 'date', long: true, label: 'Data semnării', req: true, pdf: getTextName(108) },
        { key: 'partner_signedOn', type: 'date', long: true, label: 'Data semnării', pdf: getTextName(151), mirror: { when: doesPartnerDeclare, key: 'signedOn' }, show: () => false },
        { key: 'copyToChapterC', type: 'check', show: isSelf, label: 'Instituția îmi cere completat și capitolul C', hint: 'De obicei rămâne gol când cereți pentru dvs. Dacă bifați, îl completăm cu datele deja introduse.' },
        createEducationField('education_copy', 'Ultimele studii absolvite', isCopiedToC),
        { key: 'disability_copy', type: 'choice', label: 'Aveți o dizabilitate?', req: true, show: isCopiedToC, options: [createOption('no', 'Nu'), createOption('yes', 'Da')] }] }],
    },
  ],
  after: (answers) => ['Tipăriți cererea și semnați-o la pagina 4.', ...(doesPartnerDeclare(answers) ? ['Celălalt părinte semnează declarația de la pagina 5.'] : []),
    'Lăsați liberă caseta „Certificare primar” de pe prima pagină.'],
  attachments: (answers) => {
    const attachmentList = [];
    const certifiedOccupations = (answers.occupation ?? []).filter((occupation: string) => ['pupil', 'student', 'employee', 'unemployed', 'pensioner'].includes(occupation));
    if (certifiedOccupations.length) attachmentList.push('Adeverință privind situația profesională, de la unitatea școlară, angajator sau organele competente');
    if (answers.work_worked === 'yes') attachmentList.push('Adeverință de la angajator pentru cele 12 luni lucrate, cu CUI-ul pentru România');
    if ((isNotSelf(answers) ? answers.beneficiary_disability : isCopiedToC(answers) && answers.disability_copy) === 'yes') attachmentList.push('Acte doveditoare pentru dizabilitatea persoanei îndreptățite: mandat poștal, extras de cont, decizie sau adeverință');
    for (let childNumber = 1; childNumber <= Number(answers.childCount || 1); childNumber++) {
      if (answers[`child${childNumber}_disability`] === 'yes') attachmentList.push(`Copie după certificatul de încadrare în grad de handicap pentru copilul ${childNumber}`);
    }
    return attachmentList;
  },
};

export default form;

function getTextName(textNumber: number) {
  return `Text${textNumber}`;
}

function getCheckBoxName(boxNumber: number) {
  return `Check Box${boxNumber}`;
}

/**
 * Creates an option that ticks one of this PDF's numbered check boxes.
 */
function createOption(
  /** What the answer stores. */
  value: string,
  /** What the user reads. */
  label: string,
  /** Number of the check box ticked by this option, if any. */
  boxNumber?: number,
  /** Extra explanation shown under the label. */
  hint?: string,
): Option {
  return kit.createOption(value, label, boxNumber ? getCheckBoxName(boxNumber) : undefined, hint);
}

function createNoYesOptions(noBoxNumber: number, yesBoxNumber: number) {
  return kit.createNoYesOptions(getCheckBoxName(noBoxNumber), getCheckBoxName(yesBoxNumber));
}

/**
 * Creates a hidden No/Yes question answered by whether an item was picked in a checklist.
 */
function createFieldFromList(
  /** Key of the created question. */
  key: string,
  /** Label of the created question. */
  label: string,
  /** Key of the checklist question. */
  listKey: string,
  /** Checklist value that means "yes". */
  itemValue: string,
  /** Number of the check box for "no". */
  noBoxNumber: number,
  /** Number of the check box for "yes". */
  yesBoxNumber: number,
  /** When the question applies at all. */
  applies?: When,
) {
  return kit.createFieldFromList(key, label, listKey, itemValue, getCheckBoxName(noBoxNumber), getCheckBoxName(yesBoxNumber), applies);
}

function createChapterCFields(fields: Field[]) {
  return showOnlyWhen(isNotSelf, mirrorFieldsFrom(isCopiedToC, 'applicant', /^beneficiary/, fields));
}

/**
 * Suggests the applicant's surname for every child, when applying for yourself.
 */
function suggestSurname(
  /** The user's answers. */
  answers: Data,
  /** The surname the applicant typed. */
  surname: string,
): Record<string, string> {
  return isSelf(answers) ? Object.fromEntries([1, 2, 3, 4].map((childNumber) => [`child${childNumber}_lastName`, surname])) : {};
}

// ---- An adult. Order follows the Romanian identity card.

/**
 * Creates the name, citizenship and country questions of an adult.
 */
function createIdentityFields(
  /** Prefix of the keys, naming the person (e.g. `applicant`). */
  person: string,
  /** Number of the first PDF text field. */
  firstTextNumber: number,
  /** Numbers of the check boxes for Romanian and other citizenship. */
  citizenshipBoxNumbers: [number, number],
  /** Where the country of citizenship goes in the PDF. */
  countryPdf: Field['pdf'],
): Field[] {
  return [
    { key: `${person}_lastName`, label: 'Nume', w: 3, req: true, pdf: getTextName(firstTextNumber), auto: person === 'applicant' ? 'family-name' : undefined, fills: person === 'applicant' ? (surname, answers) => suggestSurname(answers, surname) : undefined },
    { key: `${person}_firstName`, label: 'Prenume', w: 3, req: true, pdf: getTextName(firstTextNumber + 1), auto: person === 'applicant' ? 'given-name' : undefined },
    { key: `${person}_citizenship`, label: 'Cetățenie', type: 'choice', req: true, options: [createOption('ro', 'Română', citizenshipBoxNumbers[0]), createOption('other', 'Altă țară', citizenshipBoxNumbers[1])] },
    { key: `${person}_country`, label: 'Țara', req: true, pdf: countryPdf, show: (answers) => answers[`${person}_citizenship`] === 'other' },
  ];
}

/**
 * Creates the identity card questions of an adult.
 */
function createIdCardFields(
  /** Prefix of the keys, naming the person (e.g. `applicant`). */
  person: string,
  /** Number of the first PDF text field. */
  firstTextNumber: number,
): Field[] {
  return [
    { key: `${person}_cnp`, label: 'CNP', req: (answers) => answers[`${person}_citizenship`] !== 'other', check: 'cnp', numeric: true, pdf: getTextName(firstTextNumber) },
    { key: `${person}_idType`, label: 'Tipul actului', type: 'select', req: true, pdf: getTextName(firstTextNumber + 1), groups: [['Cetățeni români', ROMANIAN_IDS], ['Cetățeni străini sau apatrizi', FOREIGN_IDS]] },
    { key: `${person}_idSeries`, label: 'Seria', w: 2, req: (answers) => ['CI', 'BI'].includes(answers[`${person}_idType`]), pdf: getTextName(firstTextNumber + 2), hint: 'Ex.: MZ' },
    { key: `${person}_idNumber`, label: 'Numărul', w: 4, req: true, pdf: getTextName(firstTextNumber + 3), hint: 'Ex.: 123456' },
    { key: `${person}_issuedBy`, label: 'Emis de', w: 3, req: true, pdf: getTextName(firstTextNumber + 4), hint: 'Ex.: SPCLEP Iași' },
    { key: `${person}_issuedOn`, label: 'Data emiterii', type: 'date', w: 3, req: true, pdf: getTextName(firstTextNumber + 5), hint: 'Pe buletin: prima dată de la „Valabilitate”' },
  ];
}

/**
 * Creates the address questions, filling eight consecutive PDF text fields unless city and county are elsewhere.
 */
function createAddressQuestions(
  /** Prefix of the keys, naming the address (e.g. `applicantId`). */
  addressKey: string,
  /** Number of the first PDF text field (the street). */
  firstTextNumber: number,
  /** Numbers of the PDF text fields for the city and the county. */
  [cityTextNumber, countyTextNumber] = [firstTextNumber + 6, firstTextNumber + 7],
): Field[] {
  return createAddressFields(addressKey, { street: getTextName(firstTextNumber), number: getTextName(firstTextNumber + 1), building: getTextName(firstTextNumber + 2), entrance: getTextName(firstTextNumber + 3), apartment: getTextName(firstTextNumber + 4), sector: getTextName(firstTextNumber + 5), city: getTextName(cityTextNumber), county: getTextName(countyTextNumber) }, addressKey === 'applicantId');
}

/**
 * Creates the mobile phone and e-mail questions of an adult.
 */
function createContactFields(
  /** Prefix of the keys, naming the person (e.g. `applicant`). */
  person: string,
  /** Number of the PDF text field just before the mobile phone. */
  firstTextNumber: number,
): Field[] {
  return [
    { key: `${person}_mobile`, label: 'Telefon mobil', req: person === 'applicant', check: 'phone', tel: true, pdf: getTextName(firstTextNumber + 1), auto: person === 'applicant' ? 'tel' : undefined },
    { key: `${person}_email`, label: 'E-mail', check: 'email', pdf: getTextName(firstTextNumber + 3), auto: person === 'applicant' ? 'email' : undefined },
  ];
}

/**
 * Creates the landline and fax questions: on paper, but few people have them.
 */
function createMoreContactFields(
  /** Prefix of the keys, naming the person (e.g. `applicant`). */
  person: string,
  /** Number of the PDF text field of the landline. */
  firstTextNumber: number,
): Field[] {
  return [
    { key: `${person}_morePhones`, type: 'check', label: 'Am și telefon fix sau fax' },
    { key: `${person}_landline`, label: 'Telefon fix', w: 3, check: 'phone', tel: true, pdf: getTextName(firstTextNumber), show: (answers) => Boolean(answers[`${person}_morePhones`]) },
    { key: `${person}_fax`, label: 'Fax', w: 3, check: 'phone', tel: true, pdf: getTextName(firstTextNumber + 2), show: (answers) => Boolean(answers[`${person}_morePhones`]) },
  ];
}

/**
 * Creates the city and country questions of a home abroad.
 */
function createAbroadPlaceFields(
  /** Prefix of the keys. */
  placeKey: string,
  /** Number of the PDF text field of the city. */
  firstTextNumber: number,
  /** When the questions are asked. */
  show: When,
): Field[] {
  return showOnlyWhen(show, [
    { key: `${placeKey}_abroadHeading`, type: 'heading', label: 'Locuința din străinătate' },
    { key: `${placeKey}_abroadCity`, label: 'Localitatea', w: 3, req: true, pdf: getTextName(firstTextNumber) },
    { key: `${placeKey}_abroadCountry`, label: 'Țara', w: 3, req: true, pdf: getTextName(firstTextNumber + 1) },
  ]);
}

// ---- Work history

/**
 * Creates the start and end date questions of a period.
 */
function createPeriodFields(
  /** Prefix of the keys, naming the period. */
  periodKey: string,
  /** Number of the PDF text field of the start date. */
  fromTextNumber: number,
  /** Number of the PDF text field of the end date. */
  toTextNumber: number,
  /** When the questions are asked. */
  show = isAlwaysTrue,
): Field[] {
  return [
    { key: `${periodKey}_from`, label: 'De la', type: 'date', w: 3, req: true, pdf: getTextName(fromTextNumber), show },
    { key: `${periodKey}_to`, label: 'Până la', type: 'date', w: 3, req: true, pdf: getTextName(toTextNumber), show, notBefore: `${periodKey}_from` },
  ];
}

/**
 * Reads the newest birth date (ISO) among the children from their CNPs.
 */
function getBirthDate(
  /** The user's answers. */
  answers: Data,
): string | undefined {
  const childCnps = [1, 2, 3, 4].slice(0, Number(answers.childCount || 1)).map((childNumber) => String(answers[`child${childNumber}_cnp`] ?? ''));
  if (!childCnps.every((cnp) => /^[56]\d{12}$/.test(cnp) && !validateCnp(cnp))) return undefined;
  return childCnps.map((cnp) => `20${cnp.slice(1, 3)}-${cnp.slice(3, 5)}-${cnp.slice(5, 7)}`).sort(compareText).at(-1);
}

/**
 * Gets the given number of years ending the day before the birth.
 */
function getYearsBefore(
  /** The user's answers. */
  answers: Data,
  /** How many years the period lasts. */
  years: number,
): [string, string] | undefined {
  const birthDate = getBirthDate(answers);
  if (!birthDate) return undefined;
  const periodStart = new Date(`${birthDate}T00:00:00Z`);
  periodStart.setUTCFullYear(periodStart.getUTCFullYear() - years);
  const periodEnd = new Date(`${birthDate}T00:00:00Z`);
  periodEnd.setUTCDate(periodEnd.getUTCDate() - 1);
  return [periodStart.toISOString().slice(0, 10), periodEnd.toISOString().slice(0, 10)];
}

function formatDate(isoDate: string) {
  return isoDate.split('-').reverse().join('.');
}

function createWindowNote(key: string): Field {
  return {
    key, type: 'note', label: '', show: (answers) => Boolean(getBirthDate(answers)),
    text: (answers) => `Contează doar cei 2 ani dinaintea nașterii: ${getYearsBefore(answers, 2)!.map(formatDate).join(' – ')}.`,
  };
}

/**
 * Creates a period with a one-tap "last 12 months before the birth".
 */
function createYearPeriodFields(
  /** Prefix of the keys, naming the period. */
  periodKey: string,
  /** Number of the PDF text field of the start date. */
  fromTextNumber: number,
  /** Number of the PDF text field of the end date. */
  toTextNumber: number,
  /** When the questions are asked. */
  show: When,
): Field[] {
  return [
    { key: `${periodKey}_12`, type: 'quick', label: 'Ultimele 12 luni înainte de naștere', show: combineConditions(show, (answers) => Boolean(getBirthDate(answers))),
      set: (answers) => { const [periodStart, periodEnd] = getYearsBefore(answers, 1)!; return { [`${periodKey}_from`]: periodStart, [`${periodKey}_to`]: periodEnd }; } },
    { key: `${periodKey}_12n`, type: 'note', label: 'După ce scrieți CNP-ul copilului, puteți alege aici ultimele 12 luni dintr-o apăsare.', show: combineConditions(show, (answers) => !getBirthDate(answers)) },
    ...createPeriodFields(periodKey, fromTextNumber, toTextNumber, show),
  ];
}

/**
 * Creates the questions about 12 months worked before the birth, in Romania or in the EU.
 */
function createWorkedFields(
  /** Prefix of the keys, naming the person (`work` for the applicant). */
  person: string,
  /** Numbers of the check boxes for no, yes, in Romania and in the EU. */
  [noBoxNumber, yesBoxNumber, inRomaniaBoxNumber, inEuBoxNumber]: [number, number, number, number],
  /** Number of the first PDF text field of the periods. */
  firstTextNumber: number,
): Field[] {
  const createPlaceFields = (where: string, title: string, fromTextNumber: number): Field[] => {
    const isHere: When = (answers) => answers[`${person}_worked`] === 'yes' && hasChosen(answers, `${person}_where`, where);
    return [{ key: `${person}_${where}_h`, type: 'heading', label: title, show: isHere }, ...createYearPeriodFields(`${person}_${where}`, fromTextNumber, fromTextNumber + 1, isHere)];
  };
  return [
    { key: `${person}_worked`, label: `${person === 'work' ? 'Ați' : 'A'} lucrat cel puțin 12 luni la rând în cei 2 ani dinaintea nașterii copilului?`, type: 'choice', req: true, options: createNoYesOptions(noBoxNumber, yesBoxNumber) },
    { key: `${person}_where`, label: 'Unde?', type: 'multi', req: true, show: (answers) => answers[`${person}_worked`] === 'yes', options: [createOption('ro', 'În România', inRomaniaBoxNumber), createOption('eu', 'În UE, SEE sau Elveția', inEuBoxNumber)] },
    ...createPlaceFields('ro', 'Perioada lucrată în România', firstTextNumber),
    ...createPlaceFields('eu', 'Perioada lucrată în UE, SEE sau Elveția', firstTextNumber + 2),
  ];
}

/**
 * Creates the questions about assimilated periods (unemployment, sick leave, studies...) before the birth.
 */
function createAssimilatedFields(
  /** Prefix of the keys, naming the person (`work` for the applicant). */
  person: string,
  /** Numbers of the check boxes for no and yes. */
  [noBoxNumber, yesBoxNumber]: [number, number],
  /** Number of the first PDF text field of the periods. */
  firstTextNumber: number,
  /** How many periods the PDF has room for. */
  rowCount: number,
): Field[] {
  return [
    { key: `${person}_assimilated`, label: `${person === 'work' ? 'Ați' : 'A'} avut 12 luni la rând de șomaj, concediu medical, concediu de creștere a copilului, studii la zi sau altă perioadă asimilată?`, type: 'choice', req: true, options: createNoYesOptions(noBoxNumber, yesBoxNumber), hint: 'Tot în cei 2 ani dinaintea nașterii. Formularul le numește „perioade asimilate”.' },
    ...Array.from({ length: rowCount }, (_, rowIndex): Field[] => {
      const rowKey = `${person}_assimilated${rowIndex + 1}`;
      const show = (answers: Data) => answers[`${person}_assimilated`] === 'yes' && (rowIndex === 0 || Boolean(answers[`${person}_assimilated${rowIndex}_code`]));
      return [
        { key: `${rowKey}_code`, label: rowIndex ? 'Încă o perioadă (opțional)' : 'Ce fel de perioadă?', type: 'select', req: rowIndex === 0, groups: [['Conform anexei', ASSIMILATED_PERIODS]], pdf: getTextName(firstTextNumber + rowIndex * 3), show },
        ...(rowIndex === 0 ? createYearPeriodFields(rowKey, firstTextNumber + 1, firstTextNumber + 2, show) : createPeriodFields(rowKey, firstTextNumber + rowIndex * 3 + 1, firstTextNumber + rowIndex * 3 + 2, combineConditions(show, (answers) => Boolean(answers[`${rowKey}_code`])))),
      ];
    }).flat(),
  ];
}

// ---- Children

/**
 * Creates the step asking for one child's details.
 */
function createChildStep(
  /** Which child, from 1 to 4. */
  childNumber: number,
): Step {
  const firstTextNumber = 71 + (childNumber - 1) * 6;
  const firstBoxNumber = 49 + (childNumber - 1) * 8;
  const childKey = `child${childNumber}`;
  return {
    group: 'Copilul', title: childNumber === 1 ? 'Datele copilului' : `Datele copilului ${childNumber}`,
    intro: 'Le găsiți în certificatul de naștere.',
    show: (answers) => childNumber <= Number(answers.childCount || 1),
    sections: [{ fields: showOnlyWhen((answers) => childNumber <= Number(answers.childCount || 1), [
      { key: `${childKey}_lastName`, label: 'Nume', w: 3, req: true, pdf: getTextName(firstTextNumber) },
      { key: `${childKey}_firstName`, label: 'Prenume', w: 3, req: true, pdf: getTextName(firstTextNumber + 1) },
      { key: `${childKey}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: getTextName(firstTextNumber + 2) },
      { key: `${childKey}_idType`, label: 'Tipul actului', type: 'select', req: true, pdf: getTextName(firstTextNumber + 3), groups: [['Cel mai des', [BIRTH_CERTIFICATE]], ['Cetățeni români', ROMANIAN_IDS], ['Cetățeni străini sau apatrizi', FOREIGN_IDS]] },
      { key: `${childKey}_idSeries`, label: 'Seria', w: 2, pdf: getTextName(firstTextNumber + 4) },
      { key: `${childKey}_idNumber`, label: 'Numărul', w: 4, req: true, pdf: getTextName(firstTextNumber + 5) },
      { key: `${childKey}_relation`, label: 'Persoana care cere dreptul este', type: 'select', req: true,
        options: [createOption('parent', 'Părinte', firstBoxNumber), createOption('adoptive', 'Părinte adoptiv', firstBoxNumber + 4), createOption('guardian', 'Tutore', firstBoxNumber + 2),
          createOption('custody', 'Persoană care are copilul în încredințare', firstBoxNumber + 1), createOption('placement', 'Persoană care are copilul în plasament', firstBoxNumber + 3),
          createOption('emergencyPlacement', 'Persoană care are copilul în plasament în regim de urgență', firstBoxNumber + 5)] },
      { key: `${childKey}_disability`, label: 'Copilul are certificat de handicap?', type: 'choice', req: true, options: createNoYesOptions(firstBoxNumber + 6, firstBoxNumber + 7) },
    ]) }],
  };
}

/**
 * Creates the question about the last school finished.
 */
function createEducationField(
  /** Key of the question. */
  key: string,
  /** Label of the question. */
  label: string,
  /** When the question is asked. */
  show: When,
  /** Numbers of the check boxes, one per level, if the answer goes to the PDF. */
  levelBoxNumbers?: number[],
): Field {
  return {
    key, label, type: 'choice', req: true, show,
    options: ['Fără studii', 'Generale', 'Medii', 'Superioare'].map((level, levelIndex) => createOption(level, level, levelBoxNumbers?.[levelIndex])),
  };
}

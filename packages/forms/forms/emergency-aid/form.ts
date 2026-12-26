// Emergency aid from the Iași local budget: questions, when they are asked, and where each answer goes in layout.json.

import { ROMANIAN_IDS, FOREIGN_IDS, BIRTH_CERTIFICATE, COUNTIES, isAlwaysTrue, hasChosen, mirrorFieldsFrom, showOnlyWhen, createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, Step, When } from '@formulare/engine/types';
import { validateCnp, validateDate } from '@formulare/engine/validators';
import { formatAmount, parseAmount } from '@formulare/engine/amounts';
import { formatDate, endSentence, wrap } from './text';

// ---- Who the aid is for

const isForOther: When = (answers) => answers.forWhom === 'other';
const isAlone: When = (answers) => answers.forWhom === 'self' || (isForOther(answers) && answers.representedHousehold === 'alone');
const isFamily: When = (answers) => answers.forWhom === 'family' || (isForOther(answers) && answers.representedHousehold === 'family');
/** The applicant's own marital status already says whether there is a partner. */
const hasPartner: When = (answers) => isFamily(answers) && (isForOther(answers) ? answers.hasPartner === 'yes' : ['married', 'cohabiting'].includes(answers.marital));
const MAX_CHILDREN = 6;

// ---- Description of the situation: a few short questions, written as one text on the lines of page 2

const wantsFuneralAid: When = (answers) => hasChosen(answers, 'aid', 'funeral');
const wantsHardshipAid: When = (answers) => hasChosen(answers, 'aid', 'money') || hasChosen(answers, 'aid', 'goods');
const SITUATION_LINES = 6;
const SITUATION_WIDTH = 74;
/** Beyond this many characters per line the text gets too small to read comfortably. */
const SITUATION_MAX_WIDTH = 92;

/**
 * Writes the answers about the situation as the one text that goes on the lines of page 2.
 */
export function describeSituation(
  /** The user's answers. */
  answers: Data,
): string {
  const writeSentence = (when: boolean, before: string, answer?: string) => (when && answer?.trim() ? endSentence(before + answer.trim()) : '');
  return [
    writeSentence(isForOther(answers), 'Cererea este pentru: ', answers.representedName),
    writeSentence(wantsFuneralAid(answers), 'Persoana decedată: ', answers.deceased),
    writeSentence(wantsFuneralAid(answers) && !validateDate(answers.deathDate ?? ''), 'Data decesului: ', formatDate(answers.deathDate)),
    writeSentence(wantsHardshipAid(answers), '', answers.whatHappened),
    writeSentence(wantsHardshipAid(answers), 'Când: ', answers.whenHappened),
    writeSentence(wantsHardshipAid(answers), 'Ajutorul este necesar pentru: ', answers.neededFor),
    writeSentence(wantsHardshipAid(answers), 'Cost estimat: ', answers.estimatedCost),
    writeSentence(true, '', answers.moreDetails),
  ].filter(Boolean).join(' ');
}

// ---- Income: the paper has a single row, so everything is written there and added up

const INCOMES = [
  { key: 'salary', label: 'Salariu' },
  { key: 'pension', label: 'Pensie' },
  { key: 'childAllowance', label: 'Alocație pentru copii' },
  { key: 'childcare', label: 'Indemnizație de creștere a copilului' },
  { key: 'unemployment', label: 'Șomaj' },
  { key: 'social', label: 'Ajutor social', hint: 'Inclusiv venitul minim de incluziune.' },
  { key: 'disability', label: 'Indemnizație de handicap' },
  { key: 'selfEmployed', label: 'Activități independente', hint: 'De exemplu PFA.' },
  { key: 'other', label: 'Alt venit' },
];

/**
 * Adds up the ticked incomes. Gives undefined until every ticked income has a readable amount.
 */
export function getIncomeTotal(
  /** The user's answers. */
  answers: Data,
): string | undefined {
  if (hasChosen(answers, 'incomes', 'none')) return '0';
  const amounts = getChosenIncomes(answers).map((income) => parseAmount(answers[`income_${income.key}_amount`]));
  return amounts.length && !amounts.includes(undefined) ? formatAmount(amounts.reduce<number>((sum, amount) => sum + amount!, 0)) : undefined;
}

const ASSET_EXAMPLES = ['Ex.: apartament 2 camere, Iași', 'Ex.: autoturism Dacia Logan, 2009', 'Ex.: teren 500 mp, comuna Miroslava'];

const form: Form = {
  prepare: ['actul dvs. de identitate', 'sumele pe care le primește familia (salariu, pensie, alocații)', 'dacă aveți partener(ă): actul de identitate', 'dacă aveți copii: certificatele de naștere sau buletinele lor'],
  fileName: (answers) => ['cerere-ajutor-urgenta', answers.applicant_surname, answers.applicant_givenName].filter(Boolean).join('-'),
  defaults: () => {
    const now = new Date();
    const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    // The aid is for people who live in Iași, so the visible address boxes start with it.
    const iasiAddresses = Object.fromEntries(['idAddress', 'homeAddress'].flatMap((addressKey) => [[`${addressKey}_locality`, 'Iași'], [`${addressKey}_county`, 'Iași']]));
    return { ...iasiAddresses, applicant_idType: 'CI', partner_idType: 'CI', signedOn: today };
  },
  steps: [
    {
      group: 'Ajutorul', title: 'Ce ajutor cereți?',
      sections: [
        { fields: [
          { key: 'aid', type: 'multi', label: 'Am nevoie de', req: true, options: [
            createOption('money', 'Bani', 'aid_money', 'Formularul spune „ajutor bănesc”.'),
            createOption('goods', 'Produse sau alte lucruri, nu bani', 'aid_goods', 'Formularul spune „ajutor în natură”.'),
            createOption('funeral', 'Ajutor de înmormântare', 'aid_funeral')] }] },
        { fields: [
          { key: 'forWhom', type: 'choice', label: 'Pentru cine?', req: true, options: [
            createOption('self', 'Pentru mine, sunt singur(ă)', 'capacity_alone', 'Formularul spune „persoană singură”.'),
            createOption('family', 'Pentru mine și familia mea', 'capacity_family', 'Cu partener(ă), cu copii sau cu alte rude.'),
            createOption('other', 'Pentru altă persoană, ca reprezentant legal', 'capacity_person')],
            fills: suggestFamilySize },
          { key: 'representedName', label: 'Cum se numește persoana?', req: true, show: isForOther, hint: 'Nume și prenume. Formularul nu are un rând pentru nume, așa că îl scriem la descrierea situației.' },
          { key: 'representedHousehold', type: 'choice', label: 'Persoana aceasta', req: true, show: isForOther, options: [createOption('alone', 'Este singură'), createOption('family', 'Are familie')], fills: suggestFamilySize },
          { key: 'representative', label: 'Legal representative', type: 'choice', options: [createOption('yes', 'Da', 'capacity_representative')],
            derive: { when: isAlwaysTrue, get: (answers) => (answers.forWhom === 'family' || isForOther(answers) ? 'yes' : undefined) } },
          { key: 'household', label: 'Household', type: 'choice', options: [createOption('alone', 'Singură', 'family_alone'), createOption('family', 'Familie', 'family_members')],
            derive: { when: isAlwaysTrue, get: (answers) => (isAlone(answers) ? 'alone' : isFamily(answers) ? 'family' : undefined) } }] },
      ],
    },
    {
      group: 'Ajutorul', title: 'Povestiți pe scurt situația', intro: 'Din răspunsuri alcătuim descrierea de pe formular. Ajung câteva cuvinte la fiecare.',
      sections: [
        { fields: [
          ...showOnlyWhen(wantsFuneralAid, [
            { key: 'deceased', label: 'Cine a decedat?', req: true, hint: 'Numele și ce vă era. Ex.: Popescu Gheorghe, tatăl meu' },
            { key: 'deathDate', label: 'Data decesului', type: 'date', req: true }]),
          ...showOnlyWhen(wantsHardshipAid, [
            { key: 'whatHappened', label: 'Ce s-a întâmplat?', req: true, hint: 'Ex.: A ars acoperișul casei' },
            { key: 'whenHappened', label: 'Când?', hint: 'Ex.: 3 decembrie, sau: din toamnă' },
            { key: 'neededFor', label: 'Pentru ce vă trebuie ajutorul?', req: true, hint: 'Ex.: materiale pentru repararea acoperișului' },
            { key: 'estimatedCost', label: 'Cam cât costă?', hint: 'Dacă știți. Ex.: 4000 lei' }]),
          { key: 'moreDetails', label: 'Mai e ceva important?' }] },
        { title: 'Pe formular va scrie', fields: [
          { key: 'situationPreview', type: 'note', label: '', show: (answers) => Boolean(describeSituation(answers)), text: describeSituation },
          { key: 'situationLong', type: 'note', label: 'Textul este lung și va fi scris foarte mic. Încercați să îl scurtați puțin.',
            show: (answers) => getSituationLines(answers).some((line) => line.length > SITUATION_MAX_WIDTH) },
          ...Array.from({ length: SITUATION_LINES }, (_, lineIndex) => createDerivedField(`situationLine${lineIndex + 1}`, `situation_line${lineIndex + 1}`, (answers) => getSituationLines(answers)[lineIndex]))] },
      ],
    },

    {
      group: 'Despre dvs.', title: 'Cum vă numiți?', intro: 'Dvs., cel sau cea care semnează cererea. Exact ca în buletin.',
      sections: [{ fields: [
        { key: 'applicant_surname', label: 'Nume', w: 3, req: true, pdf: 'applicant_surname', auto: 'family-name',
          fills: (surname, answers) => (answers.forWhom === 'family' ? Object.fromEntries(Array.from({ length: MAX_CHILDREN }, (_, childIndex) => [`child${childIndex + 1}_surname`, surname])) : {}) as Record<string, string> },
        { key: 'applicant_givenName', label: 'Prenume', w: 3, req: true, pdf: 'applicant_givenName', auto: 'given-name' }] }],
    },
    { group: 'Despre dvs.', title: 'Datele din buletin', sections: [{ fields: [...createIdCardFields('applicant'), createIssuedOnBoxes('applicant')] }] },
    {
      group: 'Despre dvs.', title: 'Unde locuiți?', intro: 'Ajutorul se acordă celor cu domiciliul sau reședința în municipiul Iași.',
      sections: [
        { title: 'Adresa din buletin', fields: [...createAddressQuestions('idAddress'),
          { key: 'livesAtIdAddress', type: 'choice', label: 'Locuiți la această adresă?', req: true, options: createYesNoOptions() }] },
        { title: 'Adresa la care locuiți', fields: showOnlyWhen((answers) => answers.livesAtIdAddress === 'no',
          mirrorFieldsFrom((answers) => answers.livesAtIdAddress === 'yes', 'idAddress', /^homeAddress/, createAddressQuestions('homeAddress'))) },
      ],
    },
    {
      group: 'Despre dvs.', title: 'La ce telefon vă găsim?',
      sections: [{ fields: [
        { key: 'mobile', label: 'Telefon mobil', req: (answers) => !answers.hasLandline, check: 'phone', tel: true, pdf: 'mobile' },
        { key: 'hasLandline', type: 'check', label: 'Am telefon fix' },
        { key: 'landline', label: 'Telefon fix', req: true, check: 'phone', tel: true, pdf: 'landline', show: (answers) => Boolean(answers.hasLandline) }] }],
    },
    {
      group: 'Despre dvs.', title: 'Starea civilă și studiile',
      sections: [{ fields: [
        { key: 'marital', type: 'choice', label: 'Sunt', req: true, fills: suggestFamilySize, options: [
          createOption('married', 'Căsătorit(ă)', 'marital_married'), createOption('single', 'Necăsătorit(ă)', 'marital_single'),
          createOption('cohabiting', 'În uniune consensuală', 'marital_cohabiting', 'Locuiți împreună fără să fiți căsătoriți.'),
          createOption('divorced', 'Divorțat(ă)', 'marital_divorced'), createOption('separated', 'Despărțit(ă) în fapt', 'marital_separated', 'Căsătorit(ă), dar nu mai locuiți împreună.'),
          createOption('widowed', 'Văduv(ă)', 'marital_widowed')] },
        { key: 'education', type: 'choice', label: 'Ultimele studii terminate', req: true, options: [
          createOption('none', 'Fără studii', 'education_none'), createOption('primary', 'Generale', 'education_primary'),
          createOption('secondary', 'Medii', 'education_secondary'), createOption('higher', 'Superioare', 'education_higher')] }] }],
    },
    {
      group: 'Despre dvs.', title: 'Cu ce vă ocupați?',
      sections: [{ fields: [
        { key: 'work', type: 'multi', label: 'Bifați ce vi se potrivește', req: true, options: [
          createOption('employee', 'Salariat(ă)', 'work_employee'), createOption('retired', 'Pensionar(ă)', 'work_retired'), createOption('none', 'Fără loc de muncă', 'work_none'),
          createOption('unemployed', 'Șomer(ă)', 'work_unemployed'), createOption('homemaker', 'Casnic(ă)', 'work_homemaker'), createOption('occasional', 'Lucrător ocazional', 'work_occasional'),
          createOption('farmer', 'Lucrător agricol', 'work_farmer'), createOption('selfEmployed', 'Independent', 'work_selfEmployed'),
          createOption('student', 'Student(ă)', 'work_student'), createOption('pupil', 'Elev(ă)', 'work_pupil'), createOption('other', 'Altceva', 'work_other')] },
        { key: 'workOther', label: 'Ce anume?', req: true, pdf: 'work_otherText', show: (answers) => hasChosen(answers, 'work', 'other') }] }],
    },

    {
      group: 'Familia', title: 'Cine face parte din familie?', show: isFamily,
      sections: [{ fields: showOnlyWhen(isFamily, [
        createAnswerForThemNote('familyNote'),
        { key: 'hasPartner', type: 'choice', label: 'Are soț, soție sau partener(ă)?', req: true, show: isForOther, options: createYesNoOptions(), fills: suggestFamilySize },
        { key: 'childCount', type: 'choice', label: 'Câți copii sunt în familie?', req: true, fills: suggestFamilySize,
          options: [...['0', '1', '2', '3', '4', '5', '6'].map((count) => createOption(count, count)), createOption('more', 'Peste 6')] },
        { key: 'moreChildrenNote', type: 'note', label: 'Pe formular încap 6 copii. Pe ceilalți îi puteți trece de mână, pe o foaie separată.', show: (answers) => answers.childCount === 'more' },
        { key: 'familySize', label: 'Câte persoane sunt în total?', req: true, numeric: true, pdf: 'family_size', show: (answers) => Boolean(answers.childCount),
          hint: 'Numărați și persoana care are nevoie de ajutor, partenerul, copiii și celelalte rude din familie.' },
      ]) }],
    },
    {
      group: 'Familia', title: 'Datele partenerului', intro: 'Soțul, soția sau persoana cu care locuiți. Exact ca în buletin.', show: hasPartner,
      sections: [{ fields: [...showOnlyWhen(hasPartner, [
        { key: 'partner_surname', label: 'Nume', w: 3, req: true, pdf: 'partner_surname' },
        { key: 'partner_givenName', label: 'Prenume', w: 3, req: true, pdf: 'partner_givenName' },
        { key: 'partner_citizenship', label: 'Cetățenie', type: 'choice', req: true, options: [createOption('ro', 'Română', 'partner_citizen_ro'), createOption('other', 'Altă țară', 'partner_citizen_other')] },
        { key: 'partner_country', label: 'Țara', req: true, pdf: 'partner_country', show: (answers) => answers.partner_citizenship === 'other' },
        ...createIdCardFields('partner', (answers) => answers.partner_citizenship !== 'other')]), createIssuedOnBoxes('partner', hasPartner)] }],
    },
    {
      group: 'Familia', title: 'Adresa din buletinul partenerului', show: hasPartner,
      sections: [{ fields: showOnlyWhen(hasPartner, [
        { key: 'partnerSameAddress', type: 'choice', label: 'Ce adresă are în buletin?', req: true, options: [createOption('yes', 'Aceeași ca în buletinul meu'), createOption('no', 'Altă adresă')] },
        ...showOnlyWhen((answers) => answers.partnerSameAddress === 'no',
          mirrorFieldsFrom((answers) => hasPartner(answers) && answers.partnerSameAddress === 'yes', 'idAddress', /^partnerAddress/, createAddressQuestions('partnerAddress')))]) }],
    },
    ...Array.from({ length: MAX_CHILDREN }, (_, childIndex) => createChildStep(childIndex + 1)),

    {
      group: 'Venituri și bunuri', title: 'Ce venituri există?', intro: 'Formularul nu spune pentru ce perioadă. Dacă nu sunteți sigur(ă), întrebați la DAS.',
      sections: [
        { fields: [
          createAnswerForThemNote('incomeNote'),
          { key: 'incomes', type: 'multi', label: 'Bifați toate veniturile familiei sau ale persoanei singure', req: true, options: [
            ...INCOMES.map((income) => createOption(income.key, income.label, undefined, income.hint)), { ...createOption('none', 'Niciun venit', undefined, 'Pe formular va scrie „Fără venituri”.'), exclusive: true }] },
          ...INCOMES.flatMap(createIncomeFields),
          { key: 'incomeTotalNote', type: 'note', label: '', show: (answers) => getChosenIncomes(answers).some((income) => answers[`income_${income.key}_amount`]?.trim()),
            text: (answers) => {
              const incomeTotal = getIncomeTotal(answers);
              return incomeTotal ? `Total, calculat de noi: ${incomeTotal} lei.` : 'Calculăm totalul după ce scrieți toate sumele.';
            } },
          createDerivedField('incomeLine1', 'income_line1', (answers) => wrap(getIncomeText(answers), 2, 46)[0]),
          createDerivedField('incomeLine2', 'income_line2', (answers) => wrap(getIncomeText(answers), 2, 46)[1]),
          createDerivedField('incomeTotal', 'income_total', getIncomeTotal)] },
        { title: 'Beneficii de asistență socială', fields: [
          { key: 'benefits', type: 'multi', label: 'Dvs., care semnați cererea, primiți deja vreun beneficiu social?', req: true, options: [
            { ...createOption('none', 'Nu', 'benefits_none'), exclusive: true }, createOption('romania', 'Da, din România', 'benefits_romania'), createOption('abroad', 'Da, din altă țară', 'benefits_abroad')] }] },
      ],
    },
    {
      group: 'Venituri și bunuri', title: 'Ce bunuri există?', intro: 'Casă, apartament, teren, mașină sau altele, ale dvs. ori ale familiei.',
      sections: [{ fields: [
        createAnswerForThemNote('assetsNote'),
        { key: 'hasAssets', type: 'choice', label: 'Există astfel de bunuri?', req: true, options: [createOption('yes', 'Da'), createOption('no', 'Nu', undefined, 'Pe formular va scrie „Fără bunuri”.')] },
        ...[1, 2, 3, 4, 5].map(createAssetField),
        createDerivedField('assetLine1', 'asset_line1', (answers) => (answers.hasAssets === 'no' ? 'Fără bunuri' : answers.hasAssets === 'yes' ? answers.asset1 : undefined))] }],
    },

    {
      group: 'Gata', title: 'Descărcați cererea', final: true,
      sections: [
        { title: 'Ultimele detalii', fields: [
          { key: 'signedOn', type: 'date', long: true, label: 'Data semnării', req: true, pdf: 'signed_date' },
          { key: 'consentSignedOn', type: 'date', long: true, label: 'Consent date', pdf: 'consent_date', mirror: { when: isAlwaysTrue, key: 'signedOn' } },
          createDerivedField('consentName', 'consent_name', (answers) => getFullName(answers, 'applicant')),
          createDerivedField('consentSignedName', 'consent_signedName', (answers) => getFullName(answers, 'applicant')),
          createDerivedField('consentCnp', 'consent_cnp', (answers) => answers.applicant_cnp),
          createDerivedField('consentAddress', 'consent_address', (answers) => getAddressLine(answers, 'idAddress'))] },
        { title: 'Ce declarați când semnați', fields: [
          { key: 'purposeNotice', type: 'note', label: 'Pagina 3: știți că ajutorul trebuie folosit în scopul pentru care a fost dat, altfel va fi recuperat.' },
          { key: 'collectNotice', type: 'note', label: 'Pagina 3: știți că banii neridicați în 6 luni de la înregistrarea dispoziției se întorc la bugetul local.' },
          { key: 'consentNotice', type: 'note', label: 'Pagina 4: sunteți de acord ca DAS Iași să vă prelucreze datele personale. Am completat doar datele dvs.; acordul îl dați prin semnătură.' }] },
      ],
    },
  ],
  after: (answers) => ['Tipăriți toate cele 4 pagini și citiți-le.', 'Semnați la pagina 3 și la pagina 4.', 'Lăsați libere „Nr.” și „Data” de sus, de pe prima pagină.',
    ...(isFamily(answers) && answers.childCount === 'more' ? ['Treceți ceilalți copii pe o foaie separată.'] : []),
    'Direcția de Asistență Socială Iași: str. Mitropolit Varlaam nr. 54, telefon 0232 206 344.'],
  attachments: (answers) => ['Documente care dovedesc situația pentru care cereți ajutorul. Întrebați la DAS Iași ce acte trebuie în cazul dvs.',
    ...(hasChosen(answers, 'benefits', 'romania') || hasChosen(answers, 'benefits', 'abroad') ? ['Dovada beneficiilor sociale pe care le primiți: mandat poștal, extras de cont, decizie sau adeverință'] : [])],
  // The registration box is for the institution; "Nr." is printed twice for the partner; signatures are by hand.
  unused: ['office_number', 'office_date', 'partner_idNumberDuplicate', 'signature'],
};

export default form;

function createYesNoOptions() {
  return [createOption('yes', 'Da'), createOption('no', 'Nu')];
}

/**
 * Creates a field written on the PDF but never asked.
 */
function createDerivedField(
  /** Key of the field, also used as its label. */
  key: string,
  /** layout.json name of the spot it is written in. */
  pdf: string,
  /** Works out the written text from the answers. */
  getText: (answers: Data) => string | undefined,
): Field {
  return { key, label: key, pdf, derive: { when: isAlwaysTrue, get: getText } };
}

function countChildren(answers: Data) {
  return !isFamily(answers) ? 0 : answers.childCount === 'more' ? MAX_CHILDREN : Number(answers.childCount || 0);
}

/**
 * Suggests the family size from the partner and the children, as a `fills` of the questions that change it.
 */
function suggestFamilySize(
  /** The answer that changed; the size depends on all of them. */
  _: string,
  /** The user's answers. */
  answers: Data,
): Record<string, string> {
  const familySize = 1 + Number(hasPartner(answers)) + countChildren(answers);
  // A family of one means there are other relatives we don't know about, so nothing is suggested.
  return { familySize: isFamily(answers) && answers.childCount && answers.childCount !== 'more' && familySize > 1 ? String(familySize) : '' };
}

/**
 * Joins a person's surname and given name.
 */
function getFullName(
  /** The user's answers. */
  answers: Data,
  /** Key prefix of the person, e.g. `applicant`. */
  person: string,
) {
  return [answers[`${person}_surname`], answers[`${person}_givenName`]].filter(Boolean).join(' ').trim();
}

function getSituationLines(answers: Data) {
  return wrap(describeSituation(answers), SITUATION_LINES, SITUATION_WIDTH);
}

// ---- An adult

/**
 * Creates the questions about an adult's identity card.
 */
function createIdCardFields(
  /** Key prefix of the person, also their layout.json prefix. */
  person: string,
  /** Whether the CNP is required. */
  cnpRequired: Field['req'] = true,
): Field[] {
  return [
    { key: `${person}_cnp`, label: 'CNP', req: cnpRequired, check: 'cnp', numeric: true, pdf: `${person}_cnp` },
    { key: `${person}_idType`, label: 'Tipul actului', type: 'select', req: true, pdf: `${person}_idType`, groups: [['Cetățeni români', ROMANIAN_IDS], ['Cetățeni străini sau apatrizi', FOREIGN_IDS]] },
    { key: `${person}_idSeries`, label: 'Seria', w: 2, req: (answers) => ['CI', 'BI'].includes(answers[`${person}_idType`]), pdf: `${person}_idSeries`, hint: 'Ex.: MZ' },
    { key: `${person}_idNumber`, label: 'Numărul', w: 4, req: true, pdf: `${person}_idNumber`, hint: 'Ex.: 123456' },
    { key: `${person}_issuedBy`, label: 'Emis de', w: 3, req: true, pdf: `${person}_issuedBy`, hint: 'Ex.: SPCLEP Iași' },
    { key: `${person}_issuedOn`, label: 'Data emiterii', type: 'date', w: 3, req: true, hint: 'Pe buletin: prima dată de la „Valabilitate”' },
  ];
}

/**
 * Creates the printed issue date of an identity card. The paper has 8 boxes for this date: DDMMYYYY.
 */
function createIssuedOnBoxes(
  /** Key prefix of the person, also their layout.json prefix. */
  person: string,
  /** When the date is printed. */
  when: When = isAlwaysTrue,
) {
  return createDerivedField(`${person}_issuedOnBoxes`, `${person}_issuedOn`, (answers) =>
    (when(answers) && !validateDate(answers[`${person}_issuedOn`] ?? '') ? formatDate(answers[`${person}_issuedOn`]).replaceAll('.', '') : undefined));
}

/**
 * Creates the address questions.
 */
function createAddressQuestions(
  /** Key prefix of the address, also its layout.json prefix. */
  addressKey: string,
): Field[] {
  return [
    { key: `${addressKey}_locality`, label: 'Localitatea', w: 3, req: true, pdf: `${addressKey}_locality` },
    { key: `${addressKey}_county`, label: 'Județul', w: 3, req: true, pdf: `${addressKey}_county`, suggest: COUNTIES },
    { key: `${addressKey}_street`, label: 'Strada', req: true, pdf: `${addressKey}_street` },
    { key: `${addressKey}_number`, label: 'Nr.', w: 2, pdf: `${addressKey}_number` },
    { key: `${addressKey}_building`, label: 'Bloc', w: 2, pdf: `${addressKey}_building` },
    { key: `${addressKey}_entrance`, label: 'Scara', w: 2, pdf: `${addressKey}_entrance` },
    { key: `${addressKey}_floor`, label: 'Etaj', w: 3, pdf: `${addressKey}_floor` },
    { key: `${addressKey}_apartment`, label: 'Apart.', w: 3, pdf: `${addressKey}_apartment` },
  ];
}

/**
 * Writes an address on one line, e.g. "Iași, str. Unirii, nr. 5, jud. Iași".
 */
function getAddressLine(
  /** The user's answers. */
  answers: Data,
  /** Key prefix of the address. */
  addressKey: string,
): string | undefined {
  const getPart = (part: string) => String(answers[`${addressKey}_${part}`] ?? '').trim();
  const street = getPart('street');
  if (!street) return undefined;
  const namedStreet = /^(str|b-?dul|bd|bulevard|al\.|alee|calea|șos|sos|piața|piata|splai|fund)/i.test(street) ? street : `str. ${street}`;
  const numberParts = [['nr.', 'number'], ['bl.', 'building'], ['sc.', 'entrance'], ['et.', 'floor'], ['ap.', 'apartment']]
    .filter(([, part]) => getPart(part)).map(([shortName, part]) => `${shortName} ${getPart(part)}`);
  return [getPart('locality'), namedStreet, ...numberParts, getPart('county') && `jud. ${getPart('county')}`].filter(Boolean).join(', ');
}

// ---- Children

/**
 * Suggests the usual document from the age in the CNP: birth certificate under 14, identity card from 14.
 */
function suggestChildDocument(
  /** The CNP as typed. */
  typedCnp: string,
): string {
  const cnp = typedCnp.trim();
  if (validateCnp(cnp) || !/^[1256]/.test(cnp)) return '';
  const now = new Date();
  const birthYear = (Number(cnp[0]) > 2 ? 2000 : 1900) + Number(cnp.slice(1, 3));
  const birthdayPassed = (now.getMonth() + 1) * 100 + now.getDate() >= Number(cnp.slice(3, 7));
  return now.getFullYear() - birthYear - (birthdayPassed ? 0 : 1) < 14 ? 'CN' : 'CI';
}

/**
 * Creates the step about one child.
 */
function createChildStep(
  /** 1 for the first child, 2 for the second and so on. */
  childNumber: number,
): Step {
  const childKey = `child${childNumber}`;
  const doesChildExist: When = (answers) => childNumber <= countChildren(answers);
  const isPupil: When = (answers) => Boolean(answers[`${childKey}_isPupil`]);
  return {
    group: 'Familia', title: childNumber === 1 ? 'Datele copilului' : `Datele copilului ${childNumber}`, show: doesChildExist,
    sections: [{ fields: [...showOnlyWhen(doesChildExist, [
      { key: `${childKey}_surname`, label: 'Nume', w: 3, req: true, pdf: `${childKey}_surname` },
      { key: `${childKey}_givenName`, label: 'Prenume', w: 3, req: true, pdf: `${childKey}_givenName` },
      { key: `${childKey}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: `${childKey}_cnp`, fills: (cnp) => ({ [`${childKey}_idType`]: suggestChildDocument(cnp) }) },
      { key: `${childKey}_idType`, label: 'Tipul actului', type: 'select', req: true, groups: [['Cel mai des', [BIRTH_CERTIFICATE]], ['Cetățeni români', ROMANIAN_IDS], ['Cetățeni străini sau apatrizi', FOREIGN_IDS]] },
      { key: `${childKey}_idSeries`, label: 'Seria', w: 2 },
      { key: `${childKey}_idNumber`, label: 'Numărul', w: 4, req: true },
      { key: `${childKey}_isPupil`, type: 'check', label: 'Este elev(ă)' },
      { key: `${childKey}_school`, label: 'Școala', w: 4, req: true, show: isPupil, pdf: `${childKey}_school`, hint: 'Ex.: Șc. Gimn. nr. 1 Iași' },
      { key: `${childKey}_class`, label: 'Clasa', w: 2, req: true, show: isPupil, pdf: `${childKey}_class`, hint: 'Ex.: a V-a' },
    ]),
    createDerivedField(`${childKey}_document`, `${childKey}_document`, (answers) =>
      (doesChildExist(answers) && answers[`${childKey}_idNumber`] ? [answers[`${childKey}_idType`], answers[`${childKey}_idSeries`], answers[`${childKey}_idNumber`]].filter(Boolean).join(' ') : undefined)),
    ] }],
  };
}

// ---- Income

function getChosenIncomes(answers: Data) {
  return INCOMES.filter((income) => hasChosen(answers, 'incomes', income.key));
}

function getIncomeName(answers: Data, income: (typeof INCOMES)[number]) {
  return (income.key === 'other' && answers.income_other_name?.trim()) || income.label;
}

/**
 * Lists who receives an income, as names joined by commas.
 */
function getEarnerNames(
  /** The user's answers. */
  answers: Data,
  /** Key of the income in INCOMES. */
  incomeKey: string,
): string {
  if (isAlone(answers)) return isForOther(answers) ? (answers.representedName ?? '').trim() : getFullName(answers, 'applicant');
  const names: Record<string, string> = {
    me: getFullName(answers, 'applicant'), represented: (answers.representedName ?? '').trim(), partner: getFullName(answers, 'partner'),
    children: countChildren(answers) === 1 ? getFullName(answers, 'child1') : 'copiii', other: (answers[`income_${incomeKey}_whoName`] ?? '').trim(),
  };
  const offered: Record<string, boolean> = { me: !isForOther(answers), represented: isForOther(answers), partner: hasPartner(answers), children: countChildren(answers) > 0, other: true };
  return (answers[`income_${incomeKey}_who`] ?? []).filter((earner: string) => offered[earner]).map((earner: string) => names[earner]).filter(Boolean).join(', ');
}

/**
 * Writes every ticked income with its amount and who receives it, for the single income row on paper.
 */
function getIncomeText(
  /** The user's answers. */
  answers: Data,
): string {
  if (hasChosen(answers, 'incomes', 'none')) return 'Fără venituri';
  return getChosenIncomes(answers).map((income) => {
    const typedAmount = String(answers[`income_${income.key}_amount`] ?? '').trim();
    const parsedAmount = parseAmount(typedAmount);
    const earnerNames = getEarnerNames(answers, income.key);
    return `${getIncomeName(answers, income)}${typedAmount && ` ${parsedAmount === undefined ? typedAmount : `${formatAmount(parsedAmount)} lei`}`}${earnerNames && ` (${earnerNames})`}`;
  }).join('; ');
}

/**
 * Creates the questions about one ticked income.
 */
function createIncomeFields(
  /** The income, from INCOMES. */
  income: (typeof INCOMES)[number],
): Field[] {
  const incomeKey = `income_${income.key}`;
  return showOnlyWhen((answers) => hasChosen(answers, 'incomes', income.key), [
    { key: `${incomeKey}_heading`, type: 'heading', label: income.label },
    ...(income.key === 'other' ? [{ key: `${incomeKey}_name`, label: 'Ce fel de venit?', req: true }] : []),
    { key: `${incomeKey}_amount`, label: 'Suma netă, în lei', req: true, numeric: true, check: 'amount', hint: 'Doar cifre. Ex.: 2500' },
    { key: `${incomeKey}_who`, label: 'Cine primește acest venit?', type: 'multi', req: true, show: isFamily, options: [
      { ...createOption('me', 'Eu'), show: (answers) => !isForOther(answers) },
      { ...createOption('represented', 'Persoana pentru care depun cererea'), show: isForOther },
      { ...createOption('partner', 'Partenerul(a)'), show: hasPartner },
      { ...createOption('children', 'Copiii'), show: (answers) => countChildren(answers) > 0 },
      createOption('other', 'Altcineva din familie')] },
    { key: `${incomeKey}_whoName`, label: 'Numele persoanei', req: true, show: (answers) => isFamily(answers) && hasChosen(answers, `${incomeKey}_who`, 'other') },
  ]);
}

/**
 * Creates the question for one asset. Each row shows once the ones before it are filled in.
 */
function createAssetField(
  /** 1 for the first row, up to 5. */
  rowNumber: number,
): Field {
  return {
    key: `asset${rowNumber}`, label: rowNumber === 1 ? 'Ce bunuri?' : 'Încă un bun', req: rowNumber === 1, hint: rowNumber === 5 ? 'Dacă mai sunt și altele, scrieți-le tot aici.' : ASSET_EXAMPLES[rowNumber - 1],
    // Row 1 also records "none", see `assetLine1`.
    pdf: rowNumber === 1 ? undefined : `asset_line${rowNumber}`,
    show: (answers) => answers.hasAssets === 'yes' && Array.from({ length: rowNumber - 1 }, (_, rowIndex) => answers[`asset${rowIndex + 1}`]).every((asset) => asset?.trim()),
  };
}

function createAnswerForThemNote(key: string): Field {
  return { key, type: 'note', label: 'Răspundeți pentru persoana în numele căreia depuneți cererea.', show: isForOther };
}

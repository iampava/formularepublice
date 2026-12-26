// Emergency aid from the Iași local budget: questions, when they are asked, and where each answer goes in layout.json.

import { getList, getText } from '@formulare/engine/answers';
import { ROMANIAN_IDS, FOREIGN_IDS, BIRTH_CERTIFICATE, COUNTIES, isAlwaysTrue, has, mirrorFieldsFrom, showOnlyWhen, createOption, createWrittenField } from '@formulare/engine/kit';
import type { Data, Field, Form, Step, When } from '@formulare/engine/types';
import { validateCnp, validateDate } from '@formulare/engine/validators';
import { formatAmount, parseAmount } from '@formulare/engine/amounts';
import { joinFullName } from '@formulare/engine/text';
import { getToday } from '@formulare/engine/dates';
import { formatDate, endSentence, wrap } from './text';

const createYesNoOptions = () => [createOption('yes', 'Da'), createOption('no', 'Nu')];

// ---- Who the aid is for

const isForOther: When = (d) => d.forWhom === 'other';
const isAlone: When = (d) => d.forWhom === 'self' || (isForOther(d) && d.representedHousehold === 'alone');
const isFamily: When = (d) => d.forWhom === 'family' || (isForOther(d) && d.representedHousehold === 'family');
/** The applicant's own marital status already says whether there is a partner. */
const hasPartner: When = (d) => isFamily(d) && (isForOther(d) ? d.hasPartner === 'yes' : ['married', 'cohabiting'].includes(getText(d, 'marital') ?? ''));
const MAX_CHILDREN = 6;
const countChildren = (d: Data) => (!isFamily(d) ? 0 : d.childCount === 'more' ? MAX_CHILDREN : Number(d.childCount || 0));
const suggestFamilySize = (_: string, d: Data): Record<string, string> => {
  const size = 1 + Number(hasPartner(d)) + countChildren(d);
  // A family of one means there are other relatives we don't know about, so nothing is suggested.
  return { familySize: isFamily(d) && d.childCount && d.childCount !== 'more' && size > 1 ? String(size) : '' };
};

const getFullName = (d: Data, person: string) => joinFullName(getText(d, `${person}_surname`), getText(d, `${person}_givenName`));

// ---- Description of the situation: a few short questions, written as one text on the lines of page 2

const wantsFuneralAid: When = (d) => has(d, 'aid', 'funeral');
const wantsHardshipAid: When = (d) => has(d, 'aid', 'money') || has(d, 'aid', 'goods');
const SITUATION_LINES = 6;
const SITUATION_WIDTH = 74;
/** Beyond this many characters per line the text gets too small to read comfortably. */
const SITUATION_MAX_WIDTH = 92;

const getSituationLines = (d: Data) => wrap(describeSituation(d), SITUATION_LINES, SITUATION_WIDTH);

// ---- An adult

const createIdCardFields = (p: string, cnpRequired: Field['req'] = true): Field[] => [
  { key: `${p}_cnp`, label: 'CNP', req: cnpRequired, check: 'cnp', numeric: true, pdf: `${p}_cnp` },
  { key: `${p}_idType`, label: 'Tipul actului', type: 'select', req: true, pdf: `${p}_idType`, groups: [['Cetățeni români', ROMANIAN_IDS], ['Cetățeni străini sau apatrizi', FOREIGN_IDS]] },
  { key: `${p}_idSeries`, label: 'Seria', w: 2, req: (d) => ['CI', 'BI'].includes(getText(d, `${p}_idType`) ?? ''), pdf: `${p}_idSeries`, hint: 'Ex.: MZ' },
  { key: `${p}_idNumber`, label: 'Numărul', w: 4, req: true, pdf: `${p}_idNumber`, hint: 'Ex.: 123456' },
  { key: `${p}_issuedBy`, label: 'Emis de', w: 3, req: true, pdf: `${p}_issuedBy`, hint: 'Ex.: SPCLEP Iași' },
  { key: `${p}_issuedOn`, label: 'Data emiterii', type: 'date', w: 3, req: true, hint: 'Pe buletin: prima dată de la „Valabilitate”' },
];
/** The paper has 8 boxes for this date: DDMMYYYY. */
const createIssuedOnBoxes = (p: string, when: When = isAlwaysTrue) => createWrittenField(`${p}_issuedOnBoxes`, `${p}_issuedOn`, (d) => {
  const issuedOn = getText(d, `${p}_issuedOn`) ?? '';
  return when(d) && !validateDate(issuedOn) ? formatDate(issuedOn).replaceAll('.', '') : null;
});

const createAddressQuestions = (k: string): Field[] => [
  { key: `${k}_locality`, label: 'Localitatea', w: 3, req: true, pdf: `${k}_locality` },
  { key: `${k}_county`, label: 'Județul', w: 3, req: true, pdf: `${k}_county`, suggest: COUNTIES },
  { key: `${k}_street`, label: 'Strada', req: true, pdf: `${k}_street` },
  { key: `${k}_number`, label: 'Nr.', w: 2, pdf: `${k}_number` },
  { key: `${k}_building`, label: 'Bloc', w: 2, pdf: `${k}_building` },
  { key: `${k}_entrance`, label: 'Scara', w: 2, pdf: `${k}_entrance` },
  { key: `${k}_floor`, label: 'Etaj', w: 3, pdf: `${k}_floor` },
  { key: `${k}_apartment`, label: 'Apart.', w: 3, pdf: `${k}_apartment` },
];
function getAddressLine(d: Data, k: string): string | null {
  const get = (part: string) => String(d[`${k}_${part}`] ?? '').trim();
  const street = get('street');
  if (!street) return null;
  const named = /^(str|b-?dul|bd|bulevard|al\.|alee|calea|șos|sos|piața|piata|splai|fund)/i.test(street) ? street : `str. ${street}`;
  const addressParts: [short: string, part: string][] = [['nr.', 'number'], ['bl.', 'building'], ['sc.', 'entrance'], ['et.', 'floor'], ['ap.', 'apartment']];
  const parts = addressParts
    .filter(([, part]) => get(part)).map(([short, part]) => `${short} ${get(part)}`);
  return [get('locality'), named, ...parts, get('county') && `jud. ${get('county')}`].filter(Boolean).join(', ');
}

// ---- Children

/** Suggests the usual document from the age in the CNP: birth certificate under 14, identity card from 14. */
function suggestChildDocument(value: string): string {
  const code = value.trim();
  if (validateCnp(code) || !/^[1256]/.test(code)) return '';
  const now = new Date();
  const year = (Number(code.at(0)) > 2 ? 2000 : 1900) + Number(code.slice(1, 3));
  const birthdayPassed = (now.getMonth() + 1) * 100 + now.getDate() >= Number(code.slice(3, 7));
  return now.getFullYear() - year - (birthdayPassed ? 0 : 1) < 14 ? 'CN' : 'CI';
}

const createChildStep = (i: number): Step => {
  const p = `child${i}`;
  const exists: When = (d) => i <= countChildren(d);
  const isPupil: When = (d) => Boolean(d[`${p}_isPupil`]);
  return {
    group: 'Familia', title: i === 1 ? 'Datele copilului' : `Datele copilului ${i}`, show: exists,
    sections: [{ fields: [...showOnlyWhen(exists, [
      { key: `${p}_surname`, label: 'Nume', w: 3, req: true, pdf: `${p}_surname` },
      { key: `${p}_givenName`, label: 'Prenume', w: 3, req: true, pdf: `${p}_givenName` },
      { key: `${p}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: `${p}_cnp`, fills: (v) => ({ [`${p}_idType`]: suggestChildDocument(v) }) },
      { key: `${p}_idType`, label: 'Tipul actului', type: 'select', req: true, groups: [['Cel mai des', [BIRTH_CERTIFICATE]], ['Cetățeni români', ROMANIAN_IDS], ['Cetățeni străini sau apatrizi', FOREIGN_IDS]] },
      { key: `${p}_idSeries`, label: 'Seria', w: 2 },
      { key: `${p}_idNumber`, label: 'Numărul', w: 4, req: true },
      { key: `${p}_isPupil`, type: 'check', label: 'Este elev(ă)' },
      { key: `${p}_school`, label: 'Școala', w: 4, req: true, show: isPupil, pdf: `${p}_school`, hint: 'Ex.: Șc. Gimn. nr. 1 Iași' },
      { key: `${p}_class`, label: 'Clasa', w: 2, req: true, show: isPupil, pdf: `${p}_class`, hint: 'Ex.: a V-a' },
    ]),
    createWrittenField(`${p}_document`, `${p}_document`, (d) =>
      (exists(d) && d[`${p}_idNumber`] ? [d[`${p}_idType`], d[`${p}_idSeries`], d[`${p}_idNumber`]].filter(Boolean).join(' ') : null)),
    ] }],
  };
};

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
const getChosenIncomes = (d: Data) => INCOMES.filter((x) => has(d, 'incomes', x.key));
const getIncomeName = (d: Data, x: (typeof INCOMES)[number]) => (x.key === 'other' && getText(d, 'income_other_name')?.trim()) || x.label;

function getEarners(d: Data, key: string): string {
  if (isAlone(d)) return isForOther(d) ? (getText(d, 'representedName') ?? '').trim() : getFullName(d, 'applicant');
  const names: Record<string, string> = {
    me: getFullName(d, 'applicant'), represented: (getText(d, 'representedName') ?? '').trim(), partner: getFullName(d, 'partner'),
    children: countChildren(d) === 1 ? getFullName(d, 'child1') : 'copiii', other: (getText(d, `income_${key}_whoName`) ?? '').trim(),
  };
  const offered: Record<string, boolean> = { me: !isForOther(d), represented: isForOther(d), partner: hasPartner(d), children: countChildren(d) > 0, other: true };
  return getList(d, `income_${key}_who`).filter((w) => offered[w]).map((w) => names[w]).filter(Boolean).join(', ');
}
function getIncomeText(d: Data): string {
  if (has(d, 'incomes', 'none')) return 'Fără venituri';
  return getChosenIncomes(d).map((x) => {
    const amount = String(d[`income_${x.key}_amount`] ?? '').trim();
    const value = parseAmount(amount);
    const who = getEarners(d, x.key);
    return `${getIncomeName(d, x)}${amount && ` ${value == null ? amount : `${formatAmount(value)} lei`}`}${who && ` (${who})`}`;
  }).join('; ');
}
const createIncomeFields = (x: (typeof INCOMES)[number]): Field[] => {
  const k = `income_${x.key}`;
  return showOnlyWhen((d) => has(d, 'incomes', x.key), [
    { key: `${k}_heading`, type: 'heading', label: x.label },
    ...(x.key === 'other' ? [{ key: `${k}_name`, label: 'Ce fel de venit?', req: true }] : []),
    { key: `${k}_amount`, label: 'Suma netă, în lei', req: true, numeric: true, check: 'amount', hint: 'Doar cifre. Ex.: 2500' },
    { key: `${k}_who`, label: 'Cine primește acest venit?', type: 'multi', req: true, show: isFamily, options: [
      { ...createOption('me', 'Eu'), show: (d) => !isForOther(d) },
      { ...createOption('represented', 'Persoana pentru care depun cererea'), show: isForOther },
      { ...createOption('partner', 'Partenerul(a)'), show: hasPartner },
      { ...createOption('children', 'Copiii'), show: (d) => countChildren(d) > 0 },
      createOption('other', 'Altcineva din familie')] },
    { key: `${k}_whoName`, label: 'Numele persoanei', req: true, show: (d) => isFamily(d) && has(d, `${k}_who`, 'other') },
  ]);
};

const ASSET_EXAMPLES = ['Ex.: apartament 2 camere, Iași', 'Ex.: autoturism Dacia Logan, 2009', 'Ex.: teren 500 mp, comuna Miroslava'];
const createAssetField = (i: number): Field => ({
  key: `asset${i}`, label: i === 1 ? 'Ce bunuri?' : 'Încă un bun', req: i === 1, hint: i === 5 ? 'Dacă mai sunt și altele, scrieți-le tot aici.' : ASSET_EXAMPLES[i - 1],
  // Row 1 also records "none", see `assetLine1`.
  pdf: i === 1 ? undefined : `asset_line${i}`,
  show: (d) => d.hasAssets === 'yes' && Array.from({ length: i - 1 }, (_, n) => getText(d, `asset${n + 1}`)).every((v) => v?.trim()),
});

const createAnswerForThemNote = (key: string): Field => ({ key, type: 'note', label: 'Răspundeți pentru persoana în numele căreia depuneți cererea.', show: isForOther });

const form: Form = {
  prepare: ['actul dvs. de identitate', 'sumele pe care le primește familia (salariu, pensie, alocații)', 'dacă aveți partener(ă): actul de identitate', 'dacă aveți copii: certificatele de naștere sau buletinele lor'],
  fileName: (d) => ['cerere-ajutor-urgenta', d.applicant_surname, d.applicant_givenName].filter(Boolean).join('-'),
  defaults: () => {
    const today = getToday();
    // The aid is for people who live in Iași, so the visible address boxes start with it.
    const iasi = Object.fromEntries(['idAddress', 'homeAddress'].flatMap((k) => [[`${k}_locality`, 'Iași'], [`${k}_county`, 'Iași']]));
    return { ...iasi, applicant_idType: 'CI', partner_idType: 'CI', signedOn: today };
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
            derive: { when: isAlwaysTrue, get: (d) => (d.forWhom === 'family' || isForOther(d) ? 'yes' : null) } },
          { key: 'household', label: 'Household', type: 'choice', options: [createOption('alone', 'Singură', 'family_alone'), createOption('family', 'Familie', 'family_members')],
            derive: { when: isAlwaysTrue, get: (d) => (isAlone(d) ? 'alone' : isFamily(d) ? 'family' : null) } }] },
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
          { key: 'situationPreview', type: 'note', label: '', show: (d) => Boolean(describeSituation(d)), text: describeSituation },
          { key: 'situationLong', type: 'note', label: 'Textul este lung și va fi scris foarte mic. Încercați să îl scurtați puțin.',
            show: (d) => getSituationLines(d).some((line) => line.length > SITUATION_MAX_WIDTH) },
          ...Array.from({ length: SITUATION_LINES }, (_, i) => createWrittenField(`situationLine${i + 1}`, `situation_line${i + 1}`, (d) => getSituationLines(d).at(i) ?? null))] },
      ],
    },

    {
      group: 'Despre dvs.', title: 'Cum vă numiți?', intro: 'Dvs., cel sau cea care semnează cererea. Exact ca în buletin.',
      sections: [{ fields: [
        { key: 'applicant_surname', label: 'Nume', w: 3, req: true, pdf: 'applicant_surname', auto: 'family-name',
          fills: (v, d) => (d.forWhom === 'family' ? Object.fromEntries(Array.from({ length: MAX_CHILDREN }, (_, i): [string, string] => [`child${i + 1}_surname`, v])) : {}) },
        { key: 'applicant_givenName', label: 'Prenume', w: 3, req: true, pdf: 'applicant_givenName', auto: 'given-name' }] }],
    },
    { group: 'Despre dvs.', title: 'Datele din buletin', sections: [{ fields: [...createIdCardFields('applicant'), createIssuedOnBoxes('applicant')] }] },
    {
      group: 'Despre dvs.', title: 'Unde locuiți?', intro: 'Ajutorul se acordă celor cu domiciliul sau reședința în municipiul Iași.',
      sections: [
        { title: 'Adresa din buletin', fields: [...createAddressQuestions('idAddress'),
          { key: 'livesAtIdAddress', type: 'choice', label: 'Locuiți la această adresă?', req: true, options: createYesNoOptions() }] },
        { title: 'Adresa la care locuiți', fields: showOnlyWhen((d) => d.livesAtIdAddress === 'no',
          mirrorFieldsFrom((d) => d.livesAtIdAddress === 'yes', 'idAddress', /^homeAddress/, createAddressQuestions('homeAddress'))) },
      ],
    },
    {
      group: 'Despre dvs.', title: 'La ce telefon vă găsim?',
      sections: [{ fields: [
        { key: 'mobile', label: 'Telefon mobil', req: (d) => !d.hasLandline, check: 'phone', tel: true, pdf: 'mobile' },
        { key: 'hasLandline', type: 'check', label: 'Am telefon fix' },
        { key: 'landline', label: 'Telefon fix', req: true, check: 'phone', tel: true, pdf: 'landline', show: (d) => Boolean(d.hasLandline) }] }],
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
        { key: 'workOther', label: 'Ce anume?', req: true, pdf: 'work_otherText', show: (d) => has(d, 'work', 'other') }] }],
    },

    {
      group: 'Familia', title: 'Cine face parte din familie?', show: isFamily,
      sections: [{ fields: showOnlyWhen(isFamily, [
        createAnswerForThemNote('familyNote'),
        { key: 'hasPartner', type: 'choice', label: 'Are soț, soție sau partener(ă)?', req: true, show: isForOther, options: createYesNoOptions(), fills: suggestFamilySize },
        { key: 'childCount', type: 'choice', label: 'Câți copii sunt în familie?', req: true, fills: suggestFamilySize,
          options: [...['0', '1', '2', '3', '4', '5', '6'].map((n) => createOption(n, n)), createOption('more', 'Peste 6')] },
        { key: 'moreChildrenNote', type: 'note', label: 'Pe formular încap 6 copii. Pe ceilalți îi puteți trece de mână, pe o foaie separată.', show: (d) => d.childCount === 'more' },
        { key: 'familySize', label: 'Câte persoane sunt în total?', req: true, numeric: true, pdf: 'family_size', show: (d) => Boolean(d.childCount),
          hint: 'Numărați și persoana care are nevoie de ajutor, partenerul, copiii și celelalte rude din familie.' },
      ]) }],
    },
    {
      group: 'Familia', title: 'Datele partenerului', intro: 'Soțul, soția sau persoana cu care locuiți. Exact ca în buletin.', show: hasPartner,
      sections: [{ fields: [...showOnlyWhen(hasPartner, [
        { key: 'partner_surname', label: 'Nume', w: 3, req: true, pdf: 'partner_surname' },
        { key: 'partner_givenName', label: 'Prenume', w: 3, req: true, pdf: 'partner_givenName' },
        { key: 'partner_citizenship', label: 'Cetățenie', type: 'choice', req: true, options: [createOption('ro', 'Română', 'partner_citizen_ro'), createOption('other', 'Altă țară', 'partner_citizen_other')] },
        { key: 'partner_country', label: 'Țara', req: true, pdf: 'partner_country', show: (d) => d.partner_citizenship === 'other' },
        ...createIdCardFields('partner', (d) => d.partner_citizenship !== 'other')]), createIssuedOnBoxes('partner', hasPartner)] }],
    },
    {
      group: 'Familia', title: 'Adresa din buletinul partenerului', show: hasPartner,
      sections: [{ fields: showOnlyWhen(hasPartner, [
        { key: 'partnerSameAddress', type: 'choice', label: 'Ce adresă are în buletin?', req: true, options: [createOption('yes', 'Aceeași ca în buletinul meu'), createOption('no', 'Altă adresă')] },
        ...showOnlyWhen((d) => d.partnerSameAddress === 'no',
          mirrorFieldsFrom((d) => hasPartner(d) && d.partnerSameAddress === 'yes', 'idAddress', /^partnerAddress/, createAddressQuestions('partnerAddress')))]) }],
    },
    ...Array.from({ length: MAX_CHILDREN }, (_, i) => createChildStep(i + 1)),

    {
      group: 'Venituri și bunuri', title: 'Ce venituri există?', intro: 'Formularul nu spune pentru ce perioadă. Dacă nu sunteți sigur(ă), întrebați la DAS.',
      sections: [
        { fields: [
          createAnswerForThemNote('incomeNote'),
          { key: 'incomes', type: 'multi', label: 'Bifați toate veniturile familiei sau ale persoanei singure', req: true, options: [
            ...INCOMES.map((x) => createOption(x.key, x.label, undefined, x.hint)), { ...createOption('none', 'Niciun venit', undefined, 'Pe formular va scrie „Fără venituri”.'), exclusive: true }] },
          ...INCOMES.flatMap(createIncomeFields),
          { key: 'incomeTotalNote', type: 'note', label: '', show: (d) => getChosenIncomes(d).some((x) => getText(d, `income_${x.key}_amount`)?.trim()),
            text: (d) => {
              const total = getIncomeTotal(d);
              return total ? `Total, calculat de noi: ${total} lei.` : 'Calculăm totalul după ce scrieți toate sumele.';
            } },
          createWrittenField('incomeLine1', 'income_line1', (d) => wrap(getIncomeText(d), 2, 46).at(0) ?? null),
          createWrittenField('incomeLine2', 'income_line2', (d) => wrap(getIncomeText(d), 2, 46).at(1) ?? null),
          createWrittenField('incomeTotal', 'income_total', getIncomeTotal)] },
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
        createWrittenField('assetLine1', 'asset_line1', (d) => (d.hasAssets === 'no' ? 'Fără bunuri' : d.hasAssets === 'yes' ? getText(d, 'asset1') : null))] }],
    },

    {
      group: 'Gata', title: 'Descărcați cererea', final: true,
      sections: [
        { title: 'Ultimele detalii', fields: [
          { key: 'signedOn', type: 'date', long: true, label: 'Data semnării', req: true, pdf: 'signed_date' },
          { key: 'consentSignedOn', type: 'date', long: true, label: 'Consent date', pdf: 'consent_date', mirror: { when: isAlwaysTrue, key: 'signedOn' } },
          createWrittenField('consentName', 'consent_name', (d) => getFullName(d, 'applicant')),
          createWrittenField('consentSignedName', 'consent_signedName', (d) => getFullName(d, 'applicant')),
          createWrittenField('consentCnp', 'consent_cnp', (d) => getText(d, 'applicant_cnp')),
          createWrittenField('consentAddress', 'consent_address', (d) => getAddressLine(d, 'idAddress'))] },
        { title: 'Ce declarați când semnați', fields: [
          { key: 'purposeNotice', type: 'note', label: 'Pagina 3: știți că ajutorul trebuie folosit în scopul pentru care a fost dat, altfel va fi recuperat.' },
          { key: 'collectNotice', type: 'note', label: 'Pagina 3: știți că banii neridicați în 6 luni de la înregistrarea dispoziției se întorc la bugetul local.' },
          { key: 'consentNotice', type: 'note', label: 'Pagina 4: sunteți de acord ca DAS Iași să vă prelucreze datele personale. Am completat doar datele dvs.; acordul îl dați prin semnătură.' }] },
      ],
    },
  ],
  after: (d) => ['Tipăriți toate cele 4 pagini și citiți-le.', 'Semnați la pagina 3 și la pagina 4.', 'Lăsați libere „Nr.” și „Data” de sus, de pe prima pagină.',
    ...(isFamily(d) && d.childCount === 'more' ? ['Treceți ceilalți copii pe o foaie separată.'] : []),
    'Direcția de Asistență Socială Iași: str. Mitropolit Varlaam nr. 54, telefon 0232 206 344.'],
  attachments: (d) => ['Documente care dovedesc situația pentru care cereți ajutorul. Întrebați la DAS Iași ce acte trebuie în cazul dvs.',
    ...(has(d, 'benefits', 'romania') || has(d, 'benefits', 'abroad') ? ['Dovada beneficiilor sociale pe care le primiți: mandat poștal, extras de cont, decizie sau adeverință'] : [])],
  // The registration box is for the institution; "Nr." is printed twice for the partner; signatures are by hand.
  unused: ['office_number', 'office_date', 'partner_idNumberDuplicate', 'signature'],
};

export default form;

/** Writes the answers about the situation as one text, leaving out the answers to questions that are hidden. */
function describeSituation(
  /** The answers so far. */
  data: Data,
): string {
  const writeSentence = (applies: boolean, before: string, answer: string | null) => (applies && answer?.trim() ? endSentence(before + answer.trim()) : '');
  const deathDate = getText(data, 'deathDate') ?? '';
  return [
    writeSentence(isForOther(data), 'Cererea este pentru: ', getText(data, 'representedName')),
    writeSentence(wantsFuneralAid(data), 'Persoana decedată: ', getText(data, 'deceased')),
    writeSentence(wantsFuneralAid(data) && !validateDate(deathDate), 'Data decesului: ', formatDate(deathDate)),
    writeSentence(wantsHardshipAid(data), '', getText(data, 'whatHappened')),
    writeSentence(wantsHardshipAid(data), 'Când: ', getText(data, 'whenHappened')),
    writeSentence(wantsHardshipAid(data), 'Ajutorul este necesar pentru: ', getText(data, 'neededFor')),
    writeSentence(wantsHardshipAid(data), 'Cost estimat: ', getText(data, 'estimatedCost')),
    writeSentence(true, '', getText(data, 'moreDetails')),
  ].filter(Boolean).join(' ');
}

/** Adds up the ticked incomes; null until every ticked income has a readable amount. */
function getIncomeTotal(
  /** The answers so far. */
  data: Data,
): string | null {
  if (has(data, 'incomes', 'none')) return '0';
  const amounts = getChosenIncomes(data).map((income) => parseAmount(data[`income_${income.key}_amount`]));
  const readAmounts = amounts.filter((amount) => amount != null);
  return amounts.length && readAmounts.length === amounts.length ? formatAmount(readAmounts.reduce((sum, amount) => sum + amount, 0)) : null;
}

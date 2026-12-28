// Definition of the form: questions, when they are asked, and the PDF field each answer goes to.
// `pdf` names refer to layout.json. `mirror` = take the answer from another question.

import { getFlag, getList, getText } from '@formulare/engine/answers';
import { validateCnp } from '@formulare/engine/validators';
import * as kit from '@formulare/engine/kit';
import { ROMANIAN_IDS, FOREIGN_IDS, BIRTH_CERTIFICATE, createAddressFields, isAlwaysTrue, combineConditions, getBankFromIban, has, mirrorFieldsFrom, showOnlyWhen } from '@formulare/engine/kit';
import type { Data, Field, Form, Option, Step, When } from '@formulare/engine/types';
import { compareText } from '@formulare/engine/sorting';
import { requireValue } from '@formulare/engine/required';
import { joinFullName } from '@formulare/engine/text';
import { getToday } from '@formulare/engine/dates';

const getTextName = (n: number) => `Text${n}`;
const getCheckBoxName = (n: number) => `Check Box${n}`;
const createOption = (value: string, label: string, box?: number, hint?: string): Option => kit.createOption(value, label, box ? getCheckBoxName(box) : undefined, hint);
const createNoYesOptions = (no: number, yes: number) => kit.createNoYesOptions(getCheckBoxName(no), getCheckBoxName(yes));
const createFieldFromList = (key: string, label: string, list: string, item: string, no: number, yes: number, applies?: When) =>
  kit.createFieldFromList(key, label, list, item, getCheckBoxName(no), getCheckBoxName(yes), applies);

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
].map((label, i) => {
  const code = String(i + 1).padStart(2, '0');
  return createOption(code, `${code} – ${label}`);
});

const isSelf: When = (d) => d.applyingAs === 'self';
const isNotSelf: When = (d) => Boolean(d.applyingAs) && !isSelf(d);
/**
 * Chapter C is only for applicants acting for someone else, unless the user asks for a copy of A. Page 1 can be read
 * the other way, but DAS (social assistance) confirmed in December 2026 that chapter A is enough.
 */
const isCopiedToC: When = (d) => isSelf(d) && Boolean(d.copyToChapterC);
const doesPartnerDeclare: When = (d) => d.partnerDeclares === 'yes';
const createChapterCFields = (fields: Field[]) => showOnlyWhen(isNotSelf, mirrorFieldsFrom(isCopiedToC, 'applicant', /^beneficiary/, fields));

const suggestSurname = (d: Data, v: string): Record<string, string> =>
  isSelf(d) ? Object.fromEntries([1, 2, 3, 4].map((i) => [`child${i}_lastName`, v])) : {};

// ---- An adult. Order follows the Romanian identity card. `t` = number of the first PDF text field.

const createIdentityFields = (p: string, t: number, [romanianBox, otherCountryBox]: [number, number], country: Field['pdf']): Field[] => [
  { key: `${p}_lastName`, label: 'Nume', w: 3, req: true, pdf: getTextName(t), auto: p === 'applicant' ? 'family-name' : undefined, fills: p === 'applicant' ? (v, d) => suggestSurname(d, v) : undefined },
  { key: `${p}_firstName`, label: 'Prenume', w: 3, req: true, pdf: getTextName(t + 1), auto: p === 'applicant' ? 'given-name' : undefined },
  { key: `${p}_citizenship`, label: 'Cetățenie', type: 'choice', req: true, options: [createOption('ro', 'Română', romanianBox), createOption('other', 'Altă țară', otherCountryBox)] },
  { key: `${p}_country`, label: 'Țara', req: true, pdf: country, show: (d) => d[`${p}_citizenship`] === 'other' },
];
const createIdCardFields = (p: string, t: number): Field[] => [
  { key: `${p}_cnp`, label: 'CNP', req: (d) => d[`${p}_citizenship`] !== 'other', check: 'cnp', numeric: true, pdf: getTextName(t) },
  { key: `${p}_idType`, label: 'Tipul actului', type: 'select', req: true, pdf: getTextName(t + 1), groups: [['Cetățeni români', ROMANIAN_IDS], ['Cetățeni străini sau apatrizi', FOREIGN_IDS]] },
  { key: `${p}_idSeries`, label: 'Seria', w: 2, req: (d) => ['CI', 'BI'].includes(getText(d, `${p}_idType`) ?? ''), pdf: getTextName(t + 2), hint: 'Ex.: MZ' },
  { key: `${p}_idNumber`, label: 'Numărul', w: 4, req: true, pdf: getTextName(t + 3), hint: 'Ex.: 123456' },
  { key: `${p}_issuedBy`, label: 'Emis de', w: 3, req: true, pdf: getTextName(t + 4), hint: 'Ex.: SPCLEP Iași' },
  { key: `${p}_issuedOn`, label: 'Data emiterii', type: 'date', w: 3, req: true, pdf: getTextName(t + 5), hint: 'Pe buletin: prima dată de la „Valabilitate”' },
];
const createAddressQuestions = (k: string, t: number, [city, county] = [t + 6, t + 7]): Field[] =>
  createAddressFields(k, { street: getTextName(t), number: getTextName(t + 1), building: getTextName(t + 2), entrance: getTextName(t + 3), apartment: getTextName(t + 4), sector: getTextName(t + 5), city: getTextName(city), county: getTextName(county) }, k === 'applicantId');
const createContactFields = (p: string, t: number): Field[] => [
  { key: `${p}_mobile`, label: 'Telefon mobil', req: p === 'applicant', check: 'phone', tel: true, pdf: getTextName(t + 1), auto: p === 'applicant' ? 'tel' : undefined },
  { key: `${p}_email`, label: 'E-mail', check: 'email', pdf: getTextName(t + 3), auto: p === 'applicant' ? 'email' : undefined },
];
/** Landline and fax: on paper, but few people have them. */
const createMoreContactFields = (p: string, t: number): Field[] => [
  { key: `${p}_morePhones`, type: 'check', label: 'Am și telefon fix sau fax' },
  { key: `${p}_landline`, label: 'Telefon fix', w: 3, check: 'phone', tel: true, pdf: getTextName(t), show: (d) => Boolean(d[`${p}_morePhones`]) },
  { key: `${p}_fax`, label: 'Fax', w: 3, check: 'phone', tel: true, pdf: getTextName(t + 2), show: (d) => Boolean(d[`${p}_morePhones`]) },
];
const createAbroadPlaceFields = (p: string, t: number, show: When): Field[] => showOnlyWhen(show, [
  { key: `${p}_abroadHeading`, type: 'heading', label: 'Locuința din străinătate' },
  { key: `${p}_abroadCity`, label: 'Localitatea', w: 3, req: true, pdf: getTextName(t) },
  { key: `${p}_abroadCountry`, label: 'Țara', w: 3, req: true, pdf: getTextName(t + 1) },
]);

// ---- Work history

const createPeriodFields = (k: string, from: number, to: number, show = isAlwaysTrue): Field[] => [
  { key: `${k}_from`, label: 'De la', type: 'date', w: 3, req: true, pdf: getTextName(from), show },
  { key: `${k}_to`, label: 'Până la', type: 'date', w: 3, req: true, pdf: getTextName(to), show, notBefore: `${k}_from` },
];
/** Newest birth date (ISO) among the children, read from their CNPs. */
function getBirthDate(d: Data): string | null {
  const dates = [1, 2, 3, 4].slice(0, Number(d.childCount || 1)).map((i) => String(d[`child${i}_cnp`] ?? ''));
  if (!dates.every((c) => /^[56]\d{12}$/.test(c) && !validateCnp(c))) return null;
  return dates.map((c) => `20${c.slice(1, 3)}-${c.slice(3, 5)}-${c.slice(5, 7)}`).sort(compareText).at(-1) ?? null;
}
/** The given number of years ending the day before the birth. */
function getYearsBefore(d: Data, years: number): [string, string] | null {
  const born = getBirthDate(d);
  if (!born) return null;
  const from = new Date(`${born}T00:00:00Z`);
  from.setUTCFullYear(from.getUTCFullYear() - years);
  const to = new Date(`${born}T00:00:00Z`);
  to.setUTCDate(to.getUTCDate() - 1);
  return [from.toISOString().slice(0, 10), to.toISOString().slice(0, 10)];
}
const formatDate = (iso: string) => iso.split('-').reverse().join('.');
const createWindowNote = (key: string): Field => ({
  key, type: 'note', label: '', show: (d) => Boolean(getBirthDate(d)),
  text: (d) => `Contează doar cei 2 ani dinaintea nașterii: ${requireValue(getYearsBefore(d, 2), 'the birth date the note is shown for').map(formatDate).join(' – ')}.`,
});
/** A period with a one-tap "last 12 months before the birth". */
const createYearPeriodFields = (k: string, from: number, to: number, show: When): Field[] => [
  { key: `${k}_12`, type: 'quick', label: 'Ultimele 12 luni înainte de naștere', show: combineConditions(show, (d) => Boolean(getBirthDate(d))),
    set: (d) => { const [from, to] = requireValue(getYearsBefore(d, 1), 'the birth date the button is shown for'); return { [`${k}_from`]: from, [`${k}_to`]: to }; } },
  { key: `${k}_12n`, type: 'note', label: 'După ce scrieți CNP-ul copilului, puteți alege aici ultimele 12 luni dintr-o apăsare.', show: combineConditions(show, (d) => !getBirthDate(d)) },
  ...createPeriodFields(k, from, to, show),
];

const createWorkedFields = (p: string, [no, yes, inRomania, inEu]: [number, number, number, number], t: number): Field[] => {
  const createPlaceFields = (where: string, title: string, from: number): Field[] => {
    const isHere: When = (d) => d[`${p}_worked`] === 'yes' && has(d, `${p}_where`, where);
    return [{ key: `${p}_${where}_h`, type: 'heading', label: title, show: isHere }, ...createYearPeriodFields(`${p}_${where}`, from, from + 1, isHere)];
  };
  return [
    { key: `${p}_worked`, label: `${p === 'work' ? 'Ați' : 'A'} lucrat cel puțin 12 luni la rând în cei 2 ani dinaintea nașterii copilului?`, type: 'choice', req: true, options: createNoYesOptions(no, yes) },
    { key: `${p}_where`, label: 'Unde?', type: 'multi', req: true, show: (d) => d[`${p}_worked`] === 'yes', options: [createOption('ro', 'În România', inRomania), createOption('eu', 'În UE, SEE sau Elveția', inEu)] },
    ...createPlaceFields('ro', 'Perioada lucrată în România', t),
    ...createPlaceFields('eu', 'Perioada lucrată în UE, SEE sau Elveția', t + 2),
  ];
};
const createAssimilatedFields = (p: string, [no, yes]: [number, number], t: number, rows: number): Field[] => [
  { key: `${p}_assimilated`, label: `${p === 'work' ? 'Ați' : 'A'} avut 12 luni la rând de șomaj, concediu medical, concediu de creștere a copilului, studii la zi sau altă perioadă asimilată?`, type: 'choice', req: true, options: createNoYesOptions(no, yes), hint: 'Tot în cei 2 ani dinaintea nașterii. Formularul le numește „perioade asimilate”.' },
  ...Array.from({ length: rows }, (_, i): Field[] => {
    const k = `${p}_assimilated${i + 1}`;
    const show = (d: Data) => d[`${p}_assimilated`] === 'yes' && (i === 0 || Boolean(d[`${p}_assimilated${i}_code`]));
    return [
      { key: `${k}_code`, label: i ? 'Încă o perioadă (opțional)' : 'Ce fel de perioadă?', type: 'select', req: i === 0, groups: [['Conform anexei', ASSIMILATED_PERIODS]], pdf: getTextName(t + i * 3), show },
      ...(i === 0 ? createYearPeriodFields(k, t + 1, t + 2, show) : createPeriodFields(k, t + i * 3 + 1, t + i * 3 + 2, combineConditions(show, (d) => Boolean(d[`${k}_code`])))),
    ];
  }).flat(),
];

// ---- Children

const createChildStep = (i: number): Step => {
  const t = 71 + (i - 1) * 6;
  const c = 49 + (i - 1) * 8;
  const p = `child${i}`;
  return {
    group: 'Copilul', title: i === 1 ? 'Datele copilului' : `Datele copilului ${i}`,
    intro: 'Le găsiți în certificatul de naștere.',
    show: (d) => i <= Number(d.childCount || 1),
    sections: [{ fields: showOnlyWhen((d) => i <= Number(d.childCount || 1), [
      { key: `${p}_lastName`, label: 'Nume', w: 3, req: true, pdf: getTextName(t) },
      { key: `${p}_firstName`, label: 'Prenume', w: 3, req: true, pdf: getTextName(t + 1) },
      { key: `${p}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: getTextName(t + 2) },
      { key: `${p}_idType`, label: 'Tipul actului', type: 'select', req: true, pdf: getTextName(t + 3), groups: [['Cel mai des', [BIRTH_CERTIFICATE]], ['Cetățeni români', ROMANIAN_IDS], ['Cetățeni străini sau apatrizi', FOREIGN_IDS]] },
      { key: `${p}_idSeries`, label: 'Seria', w: 2, pdf: getTextName(t + 4) },
      { key: `${p}_idNumber`, label: 'Numărul', w: 4, req: true, pdf: getTextName(t + 5) },
      { key: `${p}_relation`, label: 'Persoana care cere dreptul este', type: 'select', req: true,
        options: [createOption('parent', 'Părinte', c), createOption('adoptive', 'Părinte adoptiv', c + 4), createOption('guardian', 'Tutore', c + 2),
          createOption('custody', 'Persoană care are copilul în încredințare', c + 1), createOption('placement', 'Persoană care are copilul în plasament', c + 3),
          createOption('emergencyPlacement', 'Persoană care are copilul în plasament în regim de urgență', c + 5)] },
      { key: `${p}_disability`, label: 'Copilul are certificat de handicap?', type: 'choice', req: true, options: createNoYesOptions(c + 6, c + 7) },
    ]) }],
  };
};

const PAST_BENEFITS = [
  { k: 'maternity', box: 84, t: 98, label: 'Indemnizație de maternitate' },
  { k: 'childRaising', box: 85, t: 100, label: 'Indemnizație de creștere a copilului' },
  { k: 'insertion', box: 86, t: 102, label: 'Stimulent lunar / de inserție' },
  { k: 'monthly', box: 87, t: 104, label: 'Indemnizație lunară' },
  { k: 'support', box: 88, t: 106, label: 'Sprijin lunar' },
];

const createEducationField = (key: string, label: string, show: When, boxes?: number[]): Field => ({
  key, label, type: 'choice', req: true, show,
  options: ['Fără studii', 'Generale', 'Medii', 'Superioare'].map((l, i) => createOption(l, l, boxes?.[i])),
});

const form: Form = {
  prepare: ['actul dvs. de identitate', 'certificatul de naștere al copilului', 'IBAN-ul, dacă vreți banii în cont', 'actul de identitate al celuilalt părinte, dacă dă și el declarația'],
  fileName: (d) => ['cerere-indemnizatie', d.applicant_lastName, d.applicant_firstName].filter(Boolean).join('-'),
  defaults: () => {
    const today = getToday();
    const children = Object.fromEntries([1, 2, 3, 4].flatMap((i) => [[`child${i}_idType`, 'CN'], [`child${i}_relation`, 'parent']]));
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
        { title: 'Adresa la care locuiți sau primiți corespondența', fields: mirrorFieldsFrom((d) => getFlag(d, 'applicant_same'), 'applicantId', /^applicantHome/, createAddressQuestions('applicantHome', 19, [152, 153])) },
      ],
    },
    {
      group: 'Despre dvs.', title: 'Cum vă putem contacta?', intro: 'Instituția vă caută aici dacă lipsește ceva din dosar.',
      sections: [{ fields: [...createContactFields('applicant', 25), ...createMoreContactFields('applicant', 25),
        // Applying for yourself: asked in "Situații mai rare".
        { key: 'applicant_abroad', label: 'Locuiți de obicei în afara României?', type: 'choice', req: true, show: isNotSelf, options: createNoYesOptions(3, 4),
          derive: { when: (d) => !isNotSelf(d), get: (d) => (getList(d, 'rare').length ? (has(d, 'rare', 'livesAbroad') ? 'yes' : 'no') : null) } },
        ...showOnlyWhen(isNotSelf, createAbroadPlaceFields('applicantAway', 17, (d) => d.applicant_abroad === 'yes')).map((f) => ({ ...f, pdf: undefined }))] }],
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
        { title: 'Adresa la care locuiește sau primește corespondența', fields: createAddressQuestions('beneficiaryHome', 48).map((f) => ({ ...f,
          show: f.show ? combineConditions(isNotSelf, f.show) : isNotSelf,
          // Copy of the applicant's A4, or this person's own C2 when both addresses match.
          mirror: { when: (d: Data) => isCopiedToC(d) || (isNotSelf(d) && getFlag(d, 'beneficiary_same')), key: (d: Data) => f.key.replace('beneficiaryHome', isCopiedToC(d) ? 'applicantHome' : 'beneficiaryId') } })) },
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
        { key: 'childCount', type: 'choice', label: 'Pentru câți copii?', req: true, options: ['1', '2', '3', '4'].map((n) => createOption(n, n)) }] }],
    },
    createChildStep(1), createChildStep(2), createChildStep(3), createChildStep(4),

    {
      group: 'Munca', title: 'Cu ce vă ocupați?', intro: 'Dacă depuneți cererea pentru altcineva, răspundeți pentru acea persoană.',
      sections: [{ fields: [
        { key: 'occupation', type: 'multi', label: 'Bifați tot ce se potrivește', req: true, options: [
          createOption('employee', 'Salariat', 22), createOption('selfEmployed', 'Independent', 21), createOption('student', 'Student', 19), createOption('pupil', 'Elev', 18),
          createOption('unemployed', 'Șomer', 23), createOption('homemaker', 'Casnic(ă)', 27), createOption('noJob', 'Fără loc de muncă', 26), createOption('farmer', 'Lucrător agricol', 20),
          createOption('casual', 'Lucrător ocazional', 24), createOption('pensioner', 'Pensionar', 25), createOption('other', 'Altceva', 28)] },
        { key: 'occupationOther', label: 'Ce anume?', req: true, pdf: getTextName(60), show: (d) => has(d, 'occupation', 'other') }] }],
    },
    {
      group: 'Munca', title: 'Înainte de nașterea copilului', intro: 'De aceste răspunsuri depinde dreptul la indemnizație.',
      sections: [
        { fields: [createWindowNote('n1'), ...createWorkedFields('work', [31, 32, 33, 34], 61),
          { key: 'income', type: 'multi', label: 'Ce venituri au fost în cele 12 luni?', req: true, show: (d) => d.work_worked === 'yes', options: [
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
          createFieldFromList('beneficiary_abroad', 'Reședința în străinătate', 'rare', 'livesAbroad', 10, 11, (d) => isNotSelf(d) || isCopiedToC(d)),
          createFieldFromList('worksAbroad', 'Lucrează în străinătate', 'rare', 'worksAbroad', 29, 30),
          createFieldFromList('personalAssistant', 'Asistent personal', 'rare', 'personalAssistant', 91, 90),
          createFieldFromList('article42', 'Indemnizația art. 42', 'rare', 'article42', 93, 92),
          ...createAbroadPlaceFields('abroadHome', 0, (d) => has(d, 'rare', 'livesAbroad')).map((f) => ({ ...f, pdf: undefined })),
          { key: 'pastBenefits', type: 'multi', label: 'Ce a mai primit?', req: true, show: (d) => has(d, 'rare', 'received'), options: PAST_BENEFITS.map((b) => createOption(b.k, b.label, b.box)) },
          ...PAST_BENEFITS.flatMap((b) => showOnlyWhen((d) => has(d, 'rare', 'received') && has(d, 'pastBenefits', b.k), [
            { key: `past_${b.k}_t`, type: 'heading', label: b.label }, ...createPeriodFields(`past_${b.k}`, b.t, b.t + 1)])),
          { key: 'noPastBenefits', label: 'Fără beneficii anterioare', type: 'choice', options: [createOption('no', 'Nu', 89)],
            derive: { when: isAlwaysTrue, get: (d) => (getList(d, 'rare').length && !has(d, 'rare', 'received') ? 'no' : null) } },
          // Where on paper the address abroad goes: A3 for the applicant, C3 for the person they act for.
          ...(['City', 'Country'] as const).flatMap((part, i): Field[] => [
            { key: `applicant_abroad${part}`, label: 'Reședința în străinătate (A3)', pdf: getTextName(17 + i), derive: { when: isAlwaysTrue, get: (d) =>
              (isSelf(d) ? (has(d, 'rare', 'livesAbroad') ? getText(d, `abroadHome_abroad${part}`) : null) : d.applicant_abroad === 'yes' ? getText(d, `applicantAway_abroad${part}`) : null) } },
            { key: `beneficiary_abroad${part}`, label: 'Reședința în străinătate (C3)', pdf: getTextName(46 + i), derive: { when: isAlwaysTrue, get: (d) =>
              ((isNotSelf(d) || isCopiedToC(d)) && has(d, 'rare', 'livesAbroad') ? getText(d, `abroadHome_abroad${part}`) : null) } }]),
        ] },
      ],
    },

    {
      group: 'Plata', title: 'Cum doriți să primiți banii?',
      sections: [{ fields: [
        { key: 'paymentMethod', type: 'choice', label: 'Doresc banii', req: true, options: [createOption('account', 'În cont bancar', 82), createOption('post', 'Prin mandat poștal', 81), createOption('other', 'Altfel', 83)] },
        ...showOnlyWhen((d) => d.paymentMethod === 'account', [
          { key: 'iban', label: 'IBAN', req: true, check: 'iban', pdf: getTextName(96), hint: 'Îl găsiți în aplicația băncii. Începe cu RO.',
            fills: (v: string) => ({ bank: getBankFromIban(v) }) },
          { key: 'bank', label: 'Banca', req: true, pdf: getTextName(97) },
          { key: 'accountIsMine', type: 'check', label: 'Contul este pe numele meu' },
          { key: 'accountHolder', label: 'Pe numele cui este contul?', req: true, pdf: getTextName(95),
            derive: { when: (d: Data) => d.paymentMethod === 'account' && getFlag(d, 'accountIsMine'), get: (d: Data) => joinFullName(getText(d, 'applicant_lastName'), getText(d, 'applicant_firstName')) || null } }]),
        // The template has no input for this dotted line, so its position is given directly.
        { key: 'paymentOther', label: 'Cum anume?', req: true, show: (d) => d.paymentMethod === 'other', pdf: { page: 3, x: 94, y: 719, w: 392 } }] }],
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
          ...showOnlyWhen(doesPartnerDeclare, mirrorFieldsFrom((d) => doesPartnerDeclare(d) && getFlag(d, 'partner_sameAsApplicant'), 'applicantId', /^partnerId/, createAddressQuestions('partnerId', 118))),
          { key: 'partner_same', type: 'check', show: doesPartnerDeclare, label: 'Locuiește la adresa din buletin' }] },
        { title: 'Adresa la care locuiește sau primește corespondența', fields: showOnlyWhen(doesPartnerDeclare, mirrorFieldsFrom((d) => doesPartnerDeclare(d) && getFlag(d, 'partner_same'), 'partnerId', /^partnerHome/, createAddressQuestions('partnerHome', 126))) },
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
  after: (d) => ['Tipăriți cererea și semnați-o la pagina 4.', ...(doesPartnerDeclare(d) ? ['Celălalt părinte semnează declarația de la pagina 5.'] : []),
    'Lăsați liberă caseta „Certificare primar” de pe prima pagină.'],
  attachments: (d) => {
    const list = [];
    const jobs = getList(d, 'occupation').filter((o) => ['pupil', 'student', 'employee', 'unemployed', 'pensioner'].includes(o));
    if (jobs.length) list.push('Adeverință privind situația profesională, de la unitatea școlară, angajator sau organele competente');
    if (d.work_worked === 'yes') list.push('Adeverință de la angajator pentru cele 12 luni lucrate, cu CUI-ul pentru România');
    if ((isNotSelf(d) ? d.beneficiary_disability : isCopiedToC(d) && d.disability_copy) === 'yes') list.push('Acte doveditoare pentru dizabilitatea persoanei îndreptățite: mandat poștal, extras de cont, decizie sau adeverință');
    for (let i = 1; i <= Number(d.childCount || 1); i++) {
      if (d[`child${i}_disability`] === 'yes') list.push(`Copie după certificatul de încadrare în grad de handicap pentru copilul ${i}`);
    }
    return list;
  },
};

export default form;

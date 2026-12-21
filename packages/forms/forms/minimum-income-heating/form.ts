// Application for social benefits under Law 196/2016: heating aid, energy supplement, minimum inclusion income.
// Layout names are `<person>.<field>`; persons are applicant, beneficiary, partner, child1-4 and adult1-4.
// The paper repeats the applicant (chapter 1) as beneficiary (chapter 2) unless they apply for someone else.

import { ROMANIAN_IDS, BIRTH_CERTIFICATE, addressFields, always, and, bankFromIban, has, mirrorFrom, noYes, opt } from '@formulare/engine/kit';
import { parseAmount } from '@formulare/engine/amounts';
import { date } from '@formulare/engine/validators';
import type { Data, Field, Form, Option, Section, Step, Target, When } from '@formulare/engine/types';

const SLOTS = [1, 2, 3, 4];
const none = (label: string): Option => ({ ...opt('none', label), exclusive: true });

// ---- Who is in the application

const forOther: When = (d) => d.role === 'other';
const forSelf: When = (d) => Boolean(d.role) && !forOther(d);
const member = (kind: string): When => (d) => ['family', 'other'].includes(d.role) && has(d, 'members', kind);
const hasPartner = member('partner');
/** Total number of children / other adults in the family, also when there are more than the paper has room for. */
const count = (d: Data, kind: 'children' | 'adults'): number =>
  !member(kind)(d) ? 0 : d[`${kind}Count`] === 'more' ? Number(d[`${kind}Total`]) || 5 : Number(d[`${kind}Count`]) || 1;
const hasChild = (i: number): When => (d) => i <= count(d, 'children');
const hasAdult = (i: number): When => (d) => i <= count(d, 'adults');

const wantsVmi: When = (d) => has(d, 'benefits', 'vmi');
const wantsEnergy: When = (d) => has(d, 'benefits', 'energy');
const wantsHeatingOrEnergy: When = (d) => has(d, 'benefits', 'heating') || wantsEnergy(d);

// ---- Building blocks

/** Limits questions, worked-out answers included, to when they apply. */
const within = (when: When, fields: Field[]): Field[] => fields.map((f): Field => ({
  ...f,
  show: f.show ? and(when, f.show) : when,
  derive: f.derive && { when: f.derive.when, get: (d) => (when(d) ? f.derive!.get(d) : undefined) },
}));
/** An answer that is never asked, only worked out and printed. */
const printed = (key: string, label: string, pdf: Target, get: (d: Data) => string | undefined): Field =>
  ({ key, label, pdf, derive: { when: always, get } });

/** A date for the paper's 8 boxes (DDMMYYYY). */
const boxedDate = (key: string, label: string, pdf: Target, extra: Partial<Field> = {}): Field[] => [
  { key, label, type: 'date', ...extra },
  printed(`${key}Printed`, label, pdf, (d) => (d[key] && !date(d[key]) ? d[key].split('-').reverse().join('') : undefined)),
];

/** The paper wants whole lei. */
export function lei(typed: unknown): number | undefined {
  const value = parseAmount(typed);
  return value === undefined ? undefined : Math.round(value);
}
const amount = (key: string, label: string, pdf: Target | undefined, extra: Partial<Field> = {}): Field[] => [
  { key, label, numeric: true, check: 'amount', w: 3, ...extra },
  ...(pdf ? [printed(`${key}Printed`, label, pdf, (d) => lei(d[key])?.toString())] : []),
];

/** Nu/Da pair on paper, answered through a shared checklist. Nothing is ticked until the list is answered. */
const ticked = (key: string, label: string, listed: When, answered: When, no?: string, yes?: string): Field => ({
  key, label, type: 'choice', options: noYes(no, yes),
  derive: { when: always, get: (d) => (answered(d) ? (listed(d) ? 'yes' : 'no') : undefined) },
});

// ---- A person

const DOCS_FOREIGN = [
  opt('PST', 'PST – permis de ședere temporară'),
  opt('PSTL', 'PSTL – permis de ședere pe termen lung'),
  opt('DI', 'DI – document de identitate'),
];
const DOCS_EU = [opt('CIN', 'CIN – certificat de înregistrare'), opt('CR', 'CR – carte de rezidență')];

const surnameSuggestions = (v: string) => Object.fromEntries(SLOTS.map((i) => [`child${i}_lastName`, v]));

const names = (p: string): Field[] => [
  { key: `${p}_lastName`, label: 'Nume', w: 3, req: true, pdf: `${p}.lastName`, auto: p === 'applicant' ? 'family-name' : undefined,
    fills: p === 'applicant' ? (v, d) => (forOther(d) ? {} : surnameSuggestions(v)) : p === 'beneficiary' ? surnameSuggestions : undefined },
  { key: `${p}_firstName`, label: 'Prenume', w: 3, req: true, pdf: `${p}.firstName`, auto: p === 'applicant' ? 'given-name' : undefined },
];
const citizenship = (p: string): Field[] => [
  { key: `${p}_citizenship`, label: 'Cetățenie', type: 'choice', req: true, options: [
    opt('ro', 'Română', `${p}.citizenRo`), opt('eu', 'Din UE', `${p}.citizenEu`), opt('nonEu', 'Din afara UE', `${p}.citizenNonEu`)] },
  { key: `${p}_country`, label: 'Țara', req: true, pdf: `${p}.country`, show: (d) => ['eu', 'nonEu'].includes(d[`${p}_citizenship`]) },
];
const idDocument = (p: string): Field[] => [
  { key: `${p}_cnp`, label: 'CNP', req: (d) => !['eu', 'nonEu'].includes(d[`${p}_citizenship`]), check: 'cnp', numeric: true, pdf: `${p}.cnp` },
  { key: `${p}_docType`, label: 'Tipul actului', type: 'select', req: true, pdf: `${p}.docType`, groups: [
    ['Cetățeni români', p === 'beneficiary' ? [...ROMANIAN_IDS, BIRTH_CERTIFICATE] : ROMANIAN_IDS],
    ['Cetățeni UE, SEE sau Elveția', DOCS_EU], ['Cetățeni străini sau apatrizi', DOCS_FOREIGN]] },
  { key: `${p}_docSeries`, label: 'Seria', w: 2, req: (d) => ['CI', 'BI'].includes(d[`${p}_docType`]), pdf: `${p}.docSeries`, hint: 'Ex.: MZ' },
  { key: `${p}_docNumber`, label: 'Numărul', w: 4, req: true, pdf: `${p}.docNumber`, hint: 'Ex.: 123456' },
  { key: `${p}_issuedBy`, label: 'Emis de', w: 3, req: true, pdf: `${p}.issuedBy`, hint: 'Ex.: SPCLEP Iași' },
  ...boxedDate(`${p}_issuedOn`, 'Data emiterii', `${p}.issuedOn`, { w: 3, req: true, hint: 'Pe buletin: prima dată de la „Valabilitate”' }),
];
const address = (p: string): Field[] => {
  const fields = addressFields(p, { county: `${p}.county`, city: `${p}.locality`, sector: `${p}.sector`, street: `${p}.street`,
    number: `${p}.number`, building: `${p}.building`, entrance: `${p}.entrance`, apartment: `${p}.apartment` });
  fields.splice(-1, 0, { key: `${p}_floor`, label: 'Etaj', w: 2, pdf: `${p}.floor` });
  return fields;
};
const phones = (p: string): Field[] => [
  { key: `${p}_mobile`, label: 'Telefon mobil', req: p === 'applicant', check: 'phone', tel: true, pdf: `${p}.mobile`, auto: p === 'applicant' ? 'tel' : undefined },
  { key: `${p}_hasLandline`, type: 'check', label: p === 'applicant' ? 'Am și telefon fix' : 'Are și telefon fix' },
  { key: `${p}_phone`, label: 'Telefon fix', check: 'phone', tel: true, pdf: `${p}.phone`, show: (d) => Boolean(d[`${p}_hasLandline`]) },
];

const EDUCATION: [string, string][] = [['eduNone', 'Fără studii'], ['eduPrimary', 'Generale'], ['eduSecondary', 'Medii'], ['eduHigher', 'Superioare']];
const OCCUPATIONS: [string, string][] = [['employee', 'Salariat'], ['pensioner', 'Pensionar'], ['unemployed', 'Șomer'], ['selfEmployed', 'Independent'],
  ['farmer', 'Lucrător agricol'], ['occasional', 'Lucrător ocazional'], ['student', 'Student'], ['pupil', 'Elev']];
const occupation = (p: string): Field[] => [
  { key: `${p}_education`, label: 'Ultimele studii absolvite', type: 'choice', req: true, options: EDUCATION.map(([v, l]) => opt(v, l, `${p}.${v}`)) },
  { key: `${p}_occupation`, label: 'Ocupația (bifați tot ce se potrivește)', type: 'multi', req: true,
    options: [...OCCUPATIONS.map(([v, l]) => opt(v, l, `${p}.${v}`)), opt('other', 'Altceva', undefined, 'De exemplu casnic(ă) sau fără loc de muncă.')] },
  { key: `${p}_otherOccupation`, label: 'Ce anume?', req: true, pdf: `${p}.otherOccupation`, show: (d) => has(d, `${p}_occupation`, 'other') },
];

/** Chapter 2: repeats the applicant, unless they apply for someone else. */
const beneficiaryFields = (fields: Field[], copied = forSelf) => within(forOther, mirrorFrom(copied, 'applicant', /^beneficiary/, fields));

// ---- Children and other adults

const RELATIONS: [string, string][] = [['natural', 'Copil natural'], ['adopted', 'Copil adoptat'], ['placement', 'Copil în plasament familial'],
  ['guardianship', 'Copil în tutelă'], ['curatorship', 'Copil în curatelă'], ['preAdoption', 'Copil încredințat spre adopție']];
const childStep = (i: number): Step => {
  const p = `child${i}`;
  const inSchool: When = (d) => ['grades1to8', 'grades9to12'].includes(d[`${p}_school`]);
  return {
    group: 'Familia', title: i === 1 ? 'Datele copilului' : `Datele copilului ${i}`, intro: 'Le găsiți în certificatul de naștere sau în buletin.', show: hasChild(i),
    sections: [{ fields: within(hasChild(i), [
      ...names(p),
      { key: `${p}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: `${p}.cnp` },
      { key: `${p}_docType`, label: 'Tipul actului', type: 'select', req: true, pdf: `${p}.docType`, groups: [['Cel mai des', [BIRTH_CERTIFICATE]], ['Cetățeni români', ROMANIAN_IDS],
        ['Cetățeni UE, SEE sau Elveția', DOCS_EU], ['Cetățeni străini sau apatrizi', DOCS_FOREIGN]] },
      { key: `${p}_docSeries`, label: 'Seria', w: 2, pdf: `${p}.docSeries` },
      { key: `${p}_docNumber`, label: 'Numărul', w: 4, req: true, pdf: `${p}.docNumber` },
      { key: `${p}_relation`, label: 'Legătura cu persoana care primește ajutorul', type: 'select', req: true, options: RELATIONS.map(([v, l]) => opt(v, l, `${p}.${v}`)) },
      { key: `${p}_school`, label: 'Merge la școală?', type: 'select', req: true, options: [
        opt('noSchool', 'Nu merge la grădiniță sau la școală', `${p}.noSchool`), opt('preschool', 'La grădiniță (preșcolar)', `${p}.preschool`),
        opt('grades1to8', 'Elev, clasele I–VIII', `${p}.grades1to8`), opt('grades9to12', 'Elev, clasele IX–XII', `${p}.grades9to12`)] },
      { key: `${p}_schoolName`, label: 'Școala', w: 3, req: true, pdf: `${p}.school`, show: inSchool, hint: 'Numărul sau numele școlii.' },
      { key: `${p}_schoolPlace`, label: 'Localitatea școlii', w: 3, req: true, pdf: `${p}.schoolPlace`, show: inSchool },
    ]) }],
  };
};

const adultSteps = (i: number): Step[] => {
  const p = `adult${i}`;
  const wasAbroad: When = (d) => d[`${p}_abroad`] === 'yes';
  const secondStay: When = (d) => wasAbroad(d) && Boolean(d[`${p}_abroadMore`]);
  const which = i === 1 ? 'celuilalt adult din familie' : `adultului ${i} din familie`;
  return [
    { group: 'Familia', title: `Datele ${which}`, intro: 'Exact ca în buletin.', show: hasAdult(i),
      sections: [{ fields: within(hasAdult(i), [...names(p), ...citizenship(p), ...idDocument(p)]) }] },
    { group: 'Familia', title: `Situația ${which}`, show: hasAdult(i), sections: [{ fields: within(hasAdult(i), [
      ...occupation(p),
      { key: `${p}_abroad`, label: 'A locuit în străinătate în ultimii 2 ani?', type: 'choice', req: true, options: noYes(`${p}.abroadNo`, `${p}.abroadYes`) },
      { key: `${p}_abroadYears1`, label: 'În ce ani?', w: 3, req: true, pdf: `${p}.abroadYears1`, show: wasAbroad, hint: 'Ex.: 2025 – 2026' },
      { key: `${p}_abroadCountry1`, label: 'În ce țară?', w: 3, req: true, pdf: `${p}.abroadCountry1`, show: wasAbroad },
      { key: `${p}_abroadMore`, label: 'A locuit și în altă țară', type: 'check', show: wasAbroad },
      { key: `${p}_abroadYears2`, label: 'În ce ani?', w: 3, req: true, pdf: `${p}.abroadYears2`, show: secondStay },
      { key: `${p}_abroadCountry2`, label: 'În ce țară?', w: 3, req: true, pdf: `${p}.abroadCountry2`, show: secondStay },
    ]) }] },
  ];
};

// ---- Disability: asked once for the whole family, the paper repeats it for every person

const DISABILITY: Option[] = [
  none('Nimeni'),
  { ...opt('applicant', 'Eu'), show: forSelf },
  { ...opt('beneficiary', 'Persoana pentru care cer ajutorul'), show: forOther },
  { ...opt('partner', 'Partenerul sau partenera'), show: hasPartner },
  ...SLOTS.map((i): Option => ({ ...opt(`child${i}`, `Copilul ${i}`), show: hasChild(i) })),
  ...SLOTS.map((i): Option => ({ ...opt(`adult${i}`, i === 1 ? 'Celălalt adult din familie' : `Adultul ${i} din familie`), show: hasAdult(i) })),
];
/** Ticks that still apply after the family changed. */
const disabled = (d: Data): string[] => DISABILITY.filter((o) => (!o.show || o.show(d)) && has(d, 'disability', o.value)).map((o) => o.value);
const disability = (p: string, applies: When): Field => ticked(`${p}_disability`, 'Grad de dizabilitate',
  (d) => disabled(d).includes(p) || (p === 'beneficiary' && disabled(d).includes('applicant')),
  (d) => applies(d) && disabled(d).length > 0, `${p}.disabilityNo`, `${p}.disabilityYes`);

// ---- Home and heating

const hasHome: When = (d) => d.homeModel !== 'none';
const HOMES: [string, string][] = [['houseYard', 'Casă cu curte'], ['house', 'Casă fără curte'], ['flat', 'Apartament la bloc'], ['social', 'Locuință socială'],
  ['work', 'Locuință de serviciu'], ['emergency', 'Locuință de necesitate'], ['none', 'Nu are locuință sau este într-o instituție']];
const SOURCES: [string, string, string?][] = [['gas', 'Gaze naturale'], ['thermal', 'Energie termică', 'Căldură de la termoficare.'], ['solid', 'Lemne, cărbuni sau alți combustibili solizi ori petrolieri'], ['electric', 'Energie electrică']];
const sources = (prefix: string): Option[] => SOURCES.map(([v, l, hint]) => opt(v, l, `${prefix}.${v}`, hint));
const SUPPLIERS = ['E.ON Energie', 'Engie', 'Electrica Furnizare', 'Hidroelectrica', 'PPC Energie'];
const contract = (source: string, title: string, clc: boolean): Field[] =>
  within((d) => hasHome(d) && wantsHeatingOrEnergy(d) && has(d, 'heating', source), [
    { key: `${source}_heading`, type: 'heading', label: title },
    { key: `${source}_supplier`, label: 'Furnizorul', req: true, pdf: `heat.${source}Supplier`, suggest: source === 'thermal' ? undefined : SUPPLIERS },
    { key: `${source}_code`, label: clc ? 'Codul de client' : 'Codul titularului de contract', w: clc ? 3 : 6, req: true, pdf: `heat.${source}Code` },
    ...(clc ? [{ key: `${source}_clc`, label: 'Codul locului de consum (CLC)', w: 3, req: true, pdf: `heat.${source}Clc` } satisfies Field] : []),
  ]);

// ---- Income, always for the month before the application

const MONTHS = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
export function previousMonth(d: Data): { month: string; year: number } | undefined {
  if (!d.signedOn || date(d.signedOn)) return undefined;
  const [y, m] = d.signedOn.split('-').map(Number);
  return m === 1 ? { month: MONTHS[11], year: y - 1 } : { month: MONTHS[m - 2], year: y };
}
const monthText = (d: Data) => { const p = previousMonth(d); return p ? `${p.month} ${p.year}` : 'luna dinaintea cererii'; };
const EARNERS: [string, string, When][] = [
  ['applicant', 'Venitul dvs. (lei)', forSelf],
  ['beneficiary', 'Venitul persoanei pentru care cereți ajutorul (lei)', forOther],
  ['partner', 'Venitul partenerului sau al partenerei (lei)', hasPartner],
  ...SLOTS.map((i): [string, string, When] => [`adult${i}`, i === 1 ? 'Venitul celuilalt adult (lei)' : `Venitul adultului ${i} (lei)`, hasAdult(i)]),
];
/** Family total; undefined until every adult's income is a valid amount. */
export function totalIncome(d: Data): number | undefined {
  const parts = EARNERS.filter(([, , applies]) => applies(d)).map(([p]) => lei(d[`${p}_income`]));
  if (d.role !== 'own' && d.extraIncome) parts.push(lei(d.extraIncome));
  return parts.some((n) => n === undefined) ? undefined : parts.reduce<number>((sum, n) => sum + n!, 0);
}

const ASSETS = ['buildings', 'land', 'oldVehicles', 'newCar', 'boat'];
const paidDirectly: When = (d) => wantsVmi(d) || (wantsHeatingOrEnergy(d) && hasHome(d) && (has(d, 'heating', 'solid') || (wantsEnergy(d) && has(d, 'otherUse', 'solid'))));

const occupationSection = (p: string, title: Field[], show: When): Section => ({ fields: within(show, [...title, ...occupation(p)]) });

const form: Form = {
  prepare: ['buletinul dvs. și al celorlalți adulți din familie', 'certificatele de naștere sau buletinele copiilor', 'veniturile familiei din luna trecută',
    'o factură recentă la gaze, căldură sau curent, dacă vă încălziți așa', 'polița de asigurare a locuinței, dacă aveți'],
  fileName: (d) => ['cerere-ajutor', d.applicant_lastName, d.applicant_firstName].filter(Boolean).join('-'),
  defaults: () => {
    const now = new Date();
    const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const adults = ['applicant', 'beneficiary', 'partner', ...SLOTS.map((i) => `adult${i}`)];
    return {
      ...Object.fromEntries(adults.flatMap((p) => [[`${p}_citizenship`, 'ro'], [`${p}_docType`, 'CI']])),
      ...Object.fromEntries(SLOTS.map((i) => [`child${i}_docType`, 'CN'])),
      accountIsMine: true, signedOn: today,
    };
  },
  steps: [
    {
      group: 'Cererea', title: 'Ce doriți să cereți?', intro: 'Puteți alege mai multe. Vă întrebăm doar ce trebuie pentru ele.',
      sections: [{ fields: [{ key: 'benefits', type: 'multi', label: 'Cer', req: true, options: [
        opt('heating', 'Ajutor pentru încălzirea locuinței', 'ask.heating'),
        opt('energy', 'Supliment pentru energie', 'ask.energy', 'Pentru lumină, gătit, apă caldă și alte consumuri în afara încălzirii.'),
        opt('vmi', 'Venit minim de incluziune (VMI)', 'ask.vmi')] }] }],
    },
    {
      group: 'Cererea', title: 'Pentru cine depuneți cererea?',
      sections: [{ fields: [
        { key: 'role', type: 'choice', label: 'Cer ajutorul', req: true, options: [
          opt('family', 'Pentru mine și familia mea', 'role.family'), opt('own', 'Doar pentru mine', 'role.own', 'Sunt persoană singură.'),
          opt('other', 'Pentru altcineva', 'role.other', 'Depun cererea în numele persoanei care are dreptul la ajutor.')] },
        { key: 'members', type: 'multi', label: 'Cine mai face parte din familie?', req: true, show: (d) => ['family', 'other'].includes(d.role), options: [
          { ...none('Nimeni, este persoană singură'), show: forOther },
          opt('partner', 'Soțul, soția, partenerul sau partenera'), opt('children', 'Copii', undefined, 'Copiii majori se trec la „alți adulți”.'), opt('adults', 'Alți adulți din familie')] },
        ...(['children', 'adults'] as const).flatMap((kind): Field[] => within(member(kind), [
          { key: `${kind}Count`, type: 'choice', label: kind === 'children' ? 'Câți copii?' : 'Câți alți adulți?', req: true, options: [...SLOTS.map((n) => opt(`${n}`, `${n}`)), opt('more', 'Mai mulți')] },
          { key: `${kind}Total`, label: 'Câți în total?', numeric: true, req: true, show: (d) => d[`${kind}Count`] === 'more' },
          { key: `${kind}Note`, type: 'note', label: 'Formularul are loc pentru 4. Întrebați instituția cum îi treceți pe ceilalți.', show: (d) => d[`${kind}Count`] === 'more' },
        ])),
        printed('familyAdults', 'Persoane majore', 'family.adults', (d) => (['family', 'other'].includes(d.role) && d.members?.length ? `${1 + Number(hasPartner(d)) + count(d, 'adults')}` : undefined)),
        printed('familyChildren', 'Copii', 'family.children', (d) => (['family', 'other'].includes(d.role) && d.members?.length ? `${count(d, 'children')}` : undefined)),
      ] }],
    },

    { group: 'Despre dvs.', title: 'Cum vă numiți?', intro: 'Exact ca în buletin.', sections: [{ fields: [...names('applicant'), ...citizenship('applicant')] }] },
    { group: 'Despre dvs.', title: 'Datele din buletin', sections: [{ fields: idDocument('applicant') }] },
    { group: 'Despre dvs.', title: 'Unde locuiți?', intro: 'Formularul are loc pentru o singură adresă: domiciliul.',
      sections: [{ fields: address('applicant') }, { title: 'Telefon', fields: phones('applicant') }] },

    { group: 'Persoana reprezentată', title: 'Pentru cine cereți ajutorul?', intro: 'Exact ca în actul de identitate al persoanei.', show: forOther,
      sections: [{ fields: beneficiaryFields([...names('beneficiary'), ...citizenship('beneficiary')]) }] },
    { group: 'Persoana reprezentată', title: 'Actul ei de identitate', show: forOther, sections: [{ fields: beneficiaryFields(idDocument('beneficiary')) }] },
    { group: 'Persoana reprezentată', title: 'Unde locuiește?', show: forOther, sections: [
      { fields: [{ key: 'sameAddress', type: 'check', label: 'La aceeași adresă ca mine', show: forOther },
        ...beneficiaryFields(address('beneficiary'), (d) => forSelf(d) || (forOther(d) && Boolean(d.sameAddress)))] },
      { title: 'Telefon', fields: beneficiaryFields(phones('beneficiary')) }] },

    { group: 'Familia', title: 'Partenerul sau partenera', intro: 'Exact ca în buletin.', show: hasPartner,
      sections: [{ fields: within(hasPartner, [...names('partner'), ...citizenship('partner'), ...idDocument('partner')]) }] },
    ...SLOTS.map(childStep),
    ...SLOTS.flatMap(adultSteps),

    { group: 'Situația', title: 'Stare civilă, studii și ocupație', sections: [
      { fields: [
        { key: 'beneficiary_heading_self', type: 'heading', label: 'Despre dvs.', show: (d) => forSelf(d) && hasPartner(d) },
        { key: 'beneficiary_heading_other', type: 'heading', label: 'Despre persoana pentru care cereți ajutorul', show: forOther },
        { key: 'maritalStatus', label: 'Starea civilă', type: 'select', req: true, options: [
          opt('married', 'Căsătorit(ă)', 'beneficiary.married'), opt('single', 'Necăsătorit(ă)', 'beneficiary.single'), opt('cohabiting', 'Uniune consensuală', 'beneficiary.cohabiting', 'Trăiesc împreună fără să fie căsătoriți.'),
          opt('widowed', 'Văduv(ă)', 'beneficiary.widowed'), opt('divorced', 'Divorțat(ă)', 'beneficiary.divorced'), opt('separated', 'Despărțit(ă) în fapt', 'beneficiary.separated')] },
        ...occupation('beneficiary')] },
      occupationSection('partner', [{ key: 'partner_heading', type: 'heading', label: 'Despre partener sau parteneră' }], hasPartner),
    ] },
    { group: 'Situația', title: 'Are cineva un grad de dizabilitate?', sections: [{ fields: [
      { key: 'disability', type: 'multi', label: 'Bifați persoanele', req: true, options: DISABILITY },
      disability('beneficiary', always), disability('partner', hasPartner),
      ...SLOTS.map((i) => disability(`child${i}`, hasChild(i))), ...SLOTS.map((i) => disability(`adult${i}`, hasAdult(i))),
    ] }] },
    { group: 'Situația', title: 'Ați mai primit astfel de ajutoare?', intro: 'Acum sau în trecut. Dacă cereți pentru altcineva, răspundeți pentru acea persoană.', sections: [{ fields: [
      { key: 'past', type: 'multi', label: 'Bifați tot ce s-a primit', req: true, options: [
        none('Niciunul'), opt('vmi', 'Venit minim de incluziune', 'beneficiary.past.vmi'), opt('energy', 'Supliment pentru energie', 'beneficiary.past.energy'),
        opt('heating', 'Ajutor pentru încălzire, în sezonul rece anterior', 'beneficiary.past.heating')] },
      { key: 'pastHeating', type: 'multi', label: 'Ajutorul de încălzire a fost pentru', req: true, show: (d) => has(d, 'past', 'heating'), options: [
        opt('gas', 'Gaze naturale', 'beneficiary.past.gas'), opt('thermal', 'Energie termică', 'beneficiary.past.thermal'),
        opt('solid', 'Lemne, cărbuni', 'beneficiary.past.solid'), opt('electric', 'Energie electrică', 'beneficiary.past.electric')] },
      ticked('pastAny', 'A beneficiat de drepturi de asistență socială', (d) => !has(d, 'past', 'none'), (d) => Boolean(d.past?.length), 'beneficiary.past.no', 'beneficiary.past.yes'),
    ] }] },

    { group: 'Locuința', title: 'Cum este locuința?', sections: [{ fields: [
      { key: 'homeModel', type: 'select', label: 'Ce fel de locuință este?', req: true, options: HOMES.map(([v, l]) => opt(v, l, `home.${v}`)) },
      ...within(hasHome, [
        { key: 'rooms', type: 'choice', label: 'Câte camere are?', req: true, options: [...SLOTS.map((n) => opt(`${n}`, `${n}`, `home.rooms${n}`)), opt('5', 'Peste 4', 'home.rooms5')] },
        { key: 'tenure', type: 'choice', label: 'A cui este locuința?', req: true, options: [
          opt('owned', 'Proprietate personală', 'home.owned'), opt('rented', 'Închiriată, de la stat sau de la un privat', 'home.rented'), opt('other', 'Altă situație')] },
        { key: 'otherTenure', label: 'Ce situație?', req: true, pdf: 'home.otherTenure', show: (d) => d.tenure === 'other' },
        { key: 'acquired', type: 'choice', label: 'Cum a fost dobândită?', req: true, show: (d) => d.tenure === 'owned', options: [
          opt('bought', 'Cumpărată', 'home.bought'), opt('inherited', 'Moștenită', 'home.inherited'), opt('other', 'Altfel')] },
        { key: 'otherAcquired', label: 'Cum anume?', req: true, pdf: 'home.otherAcquired', show: (d) => d.tenure === 'owned' && d.acquired === 'other' },
      ]),
      { key: 'sharing', type: 'choice', label: 'Mai locuiește acolo o altă familie sau altă persoană singură?', req: true, options: noYes('home.alone', 'home.together') },
    ] }] },
    { group: 'Locuința', title: 'Construcția și asigurarea', show: hasHome, sections: [{ fields: within(hasHome, [
      { key: 'construction', type: 'choice', label: 'Din ce este construită?', req: true, options: [
        opt('typeA', 'Beton, metal, lemn, piatră sau cărămidă arsă', 'home.typeA', 'Sau alte materiale tratate termic ori chimic. Pe formular: tip A.'),
        opt('typeB', 'Pereți exteriori din cărămidă nearsă', 'home.typeB', 'Sau alte materiale netratate termic ori chimic. Pe formular: tip B.')] },
      { key: 'insured', type: 'choice', label: 'Locuința este asigurată?', req: true, options: noYes('home.insuredNo', 'home.insuredYes') },
      ...within((d) => d.insured === 'yes', [
        { key: 'insurer', label: 'Societatea de asigurare', w: 3, req: true, pdf: 'home.insurer' },
        { key: 'policy', label: 'Numărul poliței', w: 3, req: true, pdf: 'home.policy' },
        { key: 'insuredFrom', label: 'Valabilă de la', type: 'date', long: true, w: 3, req: true, pdf: 'home.insuredFrom' },
        { key: 'insuredTo', label: 'Până la', type: 'date', long: true, w: 3, req: true, pdf: 'home.insuredTo', notBefore: 'insuredFrom' },
        { key: 'mandatoryCover', type: 'choice', label: 'Acoperă cutremurul, alunecările de teren și inundațiile?', req: true, options: noYes('home.coverNo', 'home.coverYes') }]),
    ]) }] },
    { group: 'Locuința', title: 'Cu ce vă încălziți?', show: hasHome, sections: [
      { fields: within(hasHome, [
        { key: 'heating', type: 'multi', label: 'Locuința se încălzește cu', req: true, options: sources('heat') },
        { key: 'invoiceNote', type: 'note', label: 'Codurile de mai jos sunt pe factură.', show: (d) => wantsHeatingOrEnergy(d) && ['gas', 'thermal', 'electric'].some((s) => has(d, 'heating', s)) }]) },
      { fields: contract('gas', 'Contractul de gaze', true) },
      { fields: contract('thermal', 'Contractul de energie termică', false) },
      { fields: contract('electric', 'Contractul de energie electrică', true) },
      { fields: [{ key: 'otherUse', type: 'multi', label: 'Ce folosiți pentru lumină, gătit, apă caldă și aparate?', req: true, show: and(hasHome, wantsEnergy), options: sources('use') }] },
    ] },

    { group: 'Venituri și bunuri', title: 'Ce venituri a avut familia luna trecută?', sections: [{ fields: [
      { key: 'incomeNote', type: 'note', label: '', text: (d) => `Scrieți sumele primite în ${monthText(d)}, în lei întregi. Dacă cineva nu a avut venituri, scrieți 0.` },
      ...EARNERS.flatMap(([p, label, applies]) => within(applies, amount(`${p}_income`, label, ['applicant', 'beneficiary'].includes(p) ? undefined : `${p}.income`, { req: true }))),
      printed('beneficiaryIncomePrinted', 'Venitul persoanei îndreptățite', 'beneficiary.income', (d) => lei(forOther(d) ? d.beneficiary_income : d.applicant_income)?.toString()),
      ...within((d) => ['family', 'other'].includes(d.role), amount('extraIncome', 'Alte venituri ale familiei (lei)', undefined, { hint: 'De exemplu pensia de întreținere pentru copii, dacă nu ați pus-o mai sus.' })),
      ...within((d) => d.sharing === 'yes', amount('sharedIncome', 'Venitul din gospodărirea împreună cu cealaltă familie sau persoană (lei pe lună)', 'income.shared', { w: 6, req: true })),
      { key: 'totalNote', type: 'note', label: '', text: (d) => {
        const unclear = [...EARNERS.filter(([, , applies]) => applies(d)).map(([p]) => d[`${p}_income`]), d.extraIncome, d.sharedIncome].find((v) => v && lei(v) === undefined);
        const total = totalIncome(d);
        return unclear ? `Nu putem citi suma „${unclear}”. Scrieți doar cifre, de exemplu 2500.`
          : total === undefined ? 'Totalul îl calculăm noi.' : `Total trecut pe formular: ${total} lei.`;
      } },
      { key: 'exceptions', type: 'note', label: 'Conform formularului, nu se socotesc, printre altele: alocația de stat pentru copii, bursele, prestațiile sociale pentru persoanele cu handicap (Legea 448/2006), banii câștigați ca zilier sau prestator casnic, ajutorul de încălzire și ajutoarele de urgență. Lista completă este la pagina 8 a cererii.' },
      printed('totalIncomePrinted', 'Venitul total', 'income.total', (d) => totalIncome(d)?.toString()),
      printed('incomeMonth', 'Luna veniturilor', 'income.month', (d) => previousMonth(d)?.month),
      printed('incomeMonthYear', 'Luna și anul veniturilor', 'month', (d) => (previousMonth(d) ? monthText(d) : undefined)),
    ] }] },
    { group: 'Venituri și bunuri', title: 'Are cineva din familie ceva din listă?', intro: 'În proprietate, închiriere, concesiune sau arendă. Răspunsul este o declarație pe propria răspundere.', sections: [{ fields: [
      { key: 'assets', type: 'multi', label: 'Bifați tot ce se potrivește', req: true, options: [
        none('Nimic din listă'),
        opt('buildings', 'Altă clădire sau locuință', 'assets.buildings', 'În afara celei în care locuiți.'),
        opt('land', 'Teren mare în intravilan', 'assets.land', 'Peste 1.200 mp la oraș sau 2.500 mp la sat, în afara terenului casei și al curții.'),
        opt('newCar', 'Mașină mai nouă de 10 ani', 'assets.newCar', 'Cu drept de circulație. Nu bifați dacă transportă persoana cu handicap din familie.'),
        opt('oldVehicles', 'Mai multe vehicule mai vechi de 10 ani', 'assets.oldVehicles', 'Cel puțin două, cu drept de circulație. Unul singur nu se bifează.'),
        opt('boat', 'Șalupă, barcă cu motor, iaht sau altă ambarcațiune', 'assets.boat', 'Nu bifați dacă locuiți în Delta Dunării și vă trebuie pentru transport.'),
        opt('farming', 'Venituri impozabile din agricultură, silvicultură sau piscicultură'),
        opt('savings', 'Economii mari în bancă', 'bankSavings', 'Conturi sau depozite care adună peste 3 câștiguri salariale medii brute, conform legii asigurărilor sociale de stat. Suma o aflați de la instituție.')] },
      ticked('ownsAssets', 'Deține bunuri din listă', (d) => ASSETS.some((a) => has(d, 'assets', a)), (d) => Boolean(d.assets?.length), 'assets.no', 'assets.yes'),
      ticked('farmIncome', 'Venituri din agricultură', (d) => has(d, 'assets', 'farming'), (d) => Boolean(d.assets?.length), 'farm.no', 'farm.yes'),
    ] }] },

    { group: 'Final', title: 'Cum doriți să primiți banii?', show: paidDirectly, sections: [{ fields: within(paidDirectly, [
      { key: 'payment', type: 'choice', label: 'Doresc banii', req: true, options: [opt('bank', 'În cont bancar', 'pay.bank'), opt('post', 'Prin mandat poștal', 'pay.post')] },
      ...within((d) => d.payment === 'bank', [
        { key: 'iban', label: 'IBAN', req: true, check: 'iban', pdf: 'pay.iban', hint: 'Îl găsiți în aplicația băncii. Începe cu RO.', fills: (v) => ({ bankName: bankFromIban(v) }) },
        { key: 'bankName', label: 'Banca', req: true, pdf: 'pay.bankName' },
        { key: 'accountIsMine', type: 'check', label: 'Contul este pe numele meu' },
        { key: 'accountHolder', label: 'Pe numele cui este contul?', req: true, pdf: 'pay.holder',
          derive: { when: (d) => Boolean(d.accountIsMine), get: (d) => [d.applicant_lastName, d.applicant_firstName].filter(Boolean).join(' ') || undefined } }]),
    ]) }] },
    { group: 'Final', title: 'Ce acorduri dați?', intro: 'Formularul cere două acorduri. Bifați-le pe cele cu care sunteți de acord.', sections: [{ fields: [
      { key: 'consent', type: 'multi', label: 'Sunt de acord cu', req: true, options: [
        opt('processing', 'Prelucrarea datelor mele personale', 'consent.processing', 'Pentru acordarea venitului minim de incluziune, a altor drepturi complementare sau sociale și pentru statistică.'),
        opt('retrieval', 'Preluarea de date despre mine și familia mea', 'consent.retrieval', 'Date și informații pentru acordarea venitului minim de incluziune.'),
        none('Nu sunt de acord cu niciunul')] }] }] },
    { group: 'Final', title: 'Descărcați cererea', final: true, sections: [{ title: 'Ultimele detalii', fields: [
      { key: 'signedOn', type: 'date', long: true, label: 'Data semnării', req: true, pdf: 'signedOn' },
      { key: 'monthNote', type: 'note', label: '', show: (d) => Boolean(previousMonth(d)), text: (d) => `Pe cerere, veniturile sunt trecute pentru ${monthText(d)}, luna dinaintea semnării.` },
      printed('signedName', 'Numele solicitantului', 'signedName', (d) => [d.applicant_lastName, d.applicant_firstName].filter(Boolean).join(' ') || undefined),
    ] }] },
  ],
  after: () => ['Citiți cererea, apoi tipăriți-o și semnați-o la pagina 10. Este o declarație pe propria răspundere.',
    'Pe prima pagină rămâne liber rândul „Unitatea administrativ-teritorială”. Întrebați instituția dacă îl completați dvs.'],
  attachments: (d) => {
    const list = [forSelf(d) ? 'Copie după actul dvs. de identitate' : 'Copie după actul de identitate al persoanei pentru care cereți ajutorul'];
    if (hasPartner(d) || count(d, 'children') || count(d, 'adults')) list.push('Copii după actele de identitate sau certificatele de naștere ale celorlalți membri ai familiei');
    if (disabled(d).some((p) => p !== 'none')) list.push('Acte doveditoare pentru gradul de dizabilitate');
    if (wantsVmi(d)) list.push('Pentru venitul minim de incluziune, DAS Iași cere și: declarație pe propria răspundere, angajament de plată, adeverințe de venit, dovada școlarizării pentru copiii de 3–16 ani, acte pentru locuință și facturi la energie');
    return list;
  },
  unused: ['administrativeUnit'],
};

export default form;

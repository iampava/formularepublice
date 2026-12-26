// Application for social benefits under Law 196/2016: heating aid, energy supplement, minimum inclusion income.
// Layout names are `<person>.<field>`; persons are applicant, beneficiary, partner, child1-4 and adult1-4.
// The paper repeats the applicant (chapter 1) as beneficiary (chapter 2) unless they apply for someone else.

import { ROMANIAN_IDS, BIRTH_CERTIFICATE, createAddressFields, isAlwaysTrue, combineConditions, getBankFromIban, hasChosen, mirrorFieldsFrom, createNoYesOptions, createOption } from '@formulare/engine/kit';
import { parseAmount } from '@formulare/engine/amounts';
import { validateDate } from '@formulare/engine/validators';
import type { Data, Field, Form, Option, Section, Step, Target, When } from '@formulare/engine/types';

const SLOTS = [1, 2, 3, 4];

// ---- Who is in the application

const isForOther: When = (answers) => answers.role === 'other';
const isForSelf: When = (answers) => Boolean(answers.role) && !isForOther(answers);
const hasPartner = hasMember('partner');

const wantsVmi: When = (answers) => hasChosen(answers, 'benefits', 'vmi');
const wantsEnergy: When = (answers) => hasChosen(answers, 'benefits', 'energy');
const wantsHeatingOrEnergy: When = (answers) => hasChosen(answers, 'benefits', 'heating') || wantsEnergy(answers);

// ---- A person

const DOCS_FOREIGN = [
  createOption('PST', 'PST – permis de ședere temporară'),
  createOption('PSTL', 'PSTL – permis de ședere pe termen lung'),
  createOption('DI', 'DI – document de identitate'),
];
const DOCS_EU = [createOption('CIN', 'CIN – certificat de înregistrare'), createOption('CR', 'CR – carte de rezidență')];

const EDUCATION: [string, string][] = [['eduNone', 'Fără studii'], ['eduPrimary', 'Generale'], ['eduSecondary', 'Medii'], ['eduHigher', 'Superioare']];
const OCCUPATIONS: [string, string][] = [['employee', 'Salariat'], ['pensioner', 'Pensionar'], ['unemployed', 'Șomer'], ['selfEmployed', 'Independent'],
  ['farmer', 'Lucrător agricol'], ['occasional', 'Lucrător ocazional'], ['student', 'Student'], ['pupil', 'Elev']];

// ---- Children and other adults

const RELATIONS: [string, string][] = [['natural', 'Copil natural'], ['adopted', 'Copil adoptat'], ['placement', 'Copil în plasament familial'],
  ['guardianship', 'Copil în tutelă'], ['curatorship', 'Copil în curatelă'], ['preAdoption', 'Copil încredințat spre adopție']];

// ---- Disability: asked once for the whole family, the paper repeats it for every person

const DISABILITY: Option[] = [
  createNoneOption('Nimeni'),
  { ...createOption('applicant', 'Eu'), show: isForSelf },
  { ...createOption('beneficiary', 'Persoana pentru care cer ajutorul'), show: isForOther },
  { ...createOption('partner', 'Partenerul sau partenera'), show: hasPartner },
  ...SLOTS.map((childNumber): Option => ({ ...createOption(`child${childNumber}`, `Copilul ${childNumber}`), show: hasChild(childNumber) })),
  ...SLOTS.map((adultNumber): Option => ({ ...createOption(`adult${adultNumber}`, adultNumber === 1 ? 'Celălalt adult din familie' : `Adultul ${adultNumber} din familie`), show: hasAdult(adultNumber) })),
];

// ---- Home and heating

const hasHome: When = (answers) => answers.homeModel !== 'none';
const HOMES: [string, string][] = [['houseYard', 'Casă cu curte'], ['house', 'Casă fără curte'], ['flat', 'Apartament la bloc'], ['social', 'Locuință socială'],
  ['work', 'Locuință de serviciu'], ['emergency', 'Locuință de necesitate'], ['none', 'Nu are locuință sau este într-o instituție']];
const SOURCES: [string, string, string?][] = [['gas', 'Gaze naturale'], ['thermal', 'Energie termică', 'Căldură de la termoficare.'], ['solid', 'Lemne, cărbuni sau alți combustibili solizi ori petrolieri'], ['electric', 'Energie electrică']];
const SUPPLIERS = ['E.ON Energie', 'Engie', 'Electrica Furnizare', 'Hidroelectrica', 'PPC Energie'];

// ---- Income, always for the month before the application

const MONTHS = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
const EARNERS: [string, string, When][] = [
  ['applicant', 'Venitul dvs. (lei)', isForSelf],
  ['beneficiary', 'Venitul persoanei pentru care cereți ajutorul (lei)', isForOther],
  ['partner', 'Venitul partenerului sau al partenerei (lei)', hasPartner],
  ...SLOTS.map((adultNumber): [string, string, When] => [`adult${adultNumber}`, adultNumber === 1 ? 'Venitul celuilalt adult (lei)' : `Venitul adultului ${adultNumber} (lei)`, hasAdult(adultNumber)]),
];

const ASSETS = ['buildings', 'land', 'oldVehicles', 'newCar', 'boat'];
const isPaidDirectly: When = (answers) => wantsVmi(answers) || (wantsHeatingOrEnergy(answers) && hasHome(answers) && (hasChosen(answers, 'heating', 'solid') || (wantsEnergy(answers) && hasChosen(answers, 'otherUse', 'solid'))));

const form: Form = {
  prepare: ['buletinul dvs. și al celorlalți adulți din familie', 'certificatele de naștere sau buletinele copiilor', 'veniturile familiei din luna trecută',
    'o factură recentă la gaze, căldură sau curent, dacă vă încălziți așa', 'polița de asigurare a locuinței, dacă aveți'],
  fileName: (answers) => ['cerere-ajutor', answers.applicant_lastName, answers.applicant_firstName].filter(Boolean).join('-'),
  defaults: () => {
    const now = new Date();
    const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const adultPersons = ['applicant', 'beneficiary', 'partner', ...SLOTS.map((adultNumber) => `adult${adultNumber}`)];
    return {
      ...Object.fromEntries(adultPersons.flatMap((person) => [[`${person}_citizenship`, 'ro'], [`${person}_docType`, 'CI']])),
      ...Object.fromEntries(SLOTS.map((childNumber) => [`child${childNumber}_docType`, 'CN'])),
      accountIsMine: true, signedOn: today,
    };
  },
  steps: [
    {
      group: 'Cererea', title: 'Ce doriți să cereți?', intro: 'Puteți alege mai multe. Vă întrebăm doar ce trebuie pentru ele.',
      sections: [{ fields: [{ key: 'benefits', type: 'multi', label: 'Cer', req: true, options: [
        createOption('heating', 'Ajutor pentru încălzirea locuinței', 'ask.heating'),
        createOption('energy', 'Supliment pentru energie', 'ask.energy', 'Pentru lumină, gătit, apă caldă și alte consumuri în afara încălzirii.'),
        createOption('vmi', 'Venit minim de incluziune (VMI)', 'ask.vmi')] }] }],
    },
    {
      group: 'Cererea', title: 'Pentru cine depuneți cererea?',
      sections: [{ fields: [
        { key: 'role', type: 'choice', label: 'Cer ajutorul', req: true, options: [
          createOption('family', 'Pentru mine și familia mea', 'role.family'), createOption('own', 'Doar pentru mine', 'role.own', 'Sunt persoană singură.'),
          createOption('other', 'Pentru altcineva', 'role.other', 'Depun cererea în numele persoanei care are dreptul la ajutor.')] },
        { key: 'members', type: 'multi', label: 'Cine mai face parte din familie?', req: true, show: (answers) => ['family', 'other'].includes(answers.role), options: [
          { ...createNoneOption('Nimeni, este persoană singură'), show: isForOther },
          createOption('partner', 'Soțul, soția, partenerul sau partenera'), createOption('children', 'Copii', undefined, 'Copiii majori se trec la „alți adulți”.'), createOption('adults', 'Alți adulți din familie')] },
        ...(['children', 'adults'] as const).flatMap((kind): Field[] => showWithin(hasMember(kind), [
          { key: `${kind}Count`, type: 'choice', label: kind === 'children' ? 'Câți copii?' : 'Câți alți adulți?', req: true, options: [...SLOTS.map((count) => createOption(`${count}`, `${count}`)), createOption('more', 'Mai mulți')] },
          { key: `${kind}Total`, label: 'Câți în total?', numeric: true, req: true, show: (answers) => answers[`${kind}Count`] === 'more' },
          { key: `${kind}Note`, type: 'note', label: 'Formularul are loc pentru 4. Întrebați instituția cum îi treceți pe ceilalți.', show: (answers) => answers[`${kind}Count`] === 'more' },
        ])),
        createPrintedField('familyAdults', 'Persoane majore', 'family.adults', (answers) => (['family', 'other'].includes(answers.role) && answers.members?.length ? `${1 + Number(hasPartner(answers)) + countMembers(answers, 'adults')}` : undefined)),
        createPrintedField('familyChildren', 'Copii', 'family.children', (answers) => (['family', 'other'].includes(answers.role) && answers.members?.length ? `${countMembers(answers, 'children')}` : undefined)),
      ] }],
    },

    { group: 'Despre dvs.', title: 'Cum vă numiți?', intro: 'Exact ca în buletin.', sections: [{ fields: [...createNameFields('applicant'), ...createCitizenshipFields('applicant')] }] },
    { group: 'Despre dvs.', title: 'Datele din buletin', sections: [{ fields: createIdDocumentFields('applicant') }] },
    { group: 'Despre dvs.', title: 'Unde locuiți?', intro: 'Formularul are loc pentru o singură adresă: domiciliul.',
      sections: [{ fields: createAddressQuestions('applicant') }, { title: 'Telefon', fields: createPhoneFields('applicant') }] },

    { group: 'Persoana reprezentată', title: 'Pentru cine cereți ajutorul?', intro: 'Exact ca în actul de identitate al persoanei.', show: isForOther,
      sections: [{ fields: createBeneficiaryFields([...createNameFields('beneficiary'), ...createCitizenshipFields('beneficiary')]) }] },
    { group: 'Persoana reprezentată', title: 'Actul ei de identitate', show: isForOther, sections: [{ fields: createBeneficiaryFields(createIdDocumentFields('beneficiary')) }] },
    { group: 'Persoana reprezentată', title: 'Unde locuiește?', show: isForOther, sections: [
      { fields: [{ key: 'sameAddress', type: 'check', label: 'La aceeași adresă ca mine', show: isForOther },
        ...createBeneficiaryFields(createAddressQuestions('beneficiary'), (answers) => isForSelf(answers) || (isForOther(answers) && Boolean(answers.sameAddress)))] },
      { title: 'Telefon', fields: createBeneficiaryFields(createPhoneFields('beneficiary')) }] },

    { group: 'Familia', title: 'Partenerul sau partenera', intro: 'Exact ca în buletin.', show: hasPartner,
      sections: [{ fields: showWithin(hasPartner, [...createNameFields('partner'), ...createCitizenshipFields('partner'), ...createIdDocumentFields('partner')]) }] },
    ...SLOTS.map(createChildStep),
    ...SLOTS.flatMap(createAdultSteps),

    { group: 'Situația', title: 'Stare civilă, studii și ocupație', sections: [
      { fields: [
        { key: 'beneficiary_heading_self', type: 'heading', label: 'Despre dvs.', show: (answers) => isForSelf(answers) && hasPartner(answers) },
        { key: 'beneficiary_heading_other', type: 'heading', label: 'Despre persoana pentru care cereți ajutorul', show: isForOther },
        { key: 'maritalStatus', label: 'Starea civilă', type: 'select', req: true, options: [
          createOption('married', 'Căsătorit(ă)', 'beneficiary.married'), createOption('single', 'Necăsătorit(ă)', 'beneficiary.single'), createOption('cohabiting', 'Uniune consensuală', 'beneficiary.cohabiting', 'Trăiesc împreună fără să fie căsătoriți.'),
          createOption('widowed', 'Văduv(ă)', 'beneficiary.widowed'), createOption('divorced', 'Divorțat(ă)', 'beneficiary.divorced'), createOption('separated', 'Despărțit(ă) în fapt', 'beneficiary.separated')] },
        ...createOccupationFields('beneficiary')] },
      createOccupationSection('partner', [{ key: 'partner_heading', type: 'heading', label: 'Despre partener sau parteneră' }], hasPartner),
    ] },
    { group: 'Situația', title: 'Are cineva un grad de dizabilitate?', sections: [{ fields: [
      { key: 'disability', type: 'multi', label: 'Bifați persoanele', req: true, options: DISABILITY },
      createDisabilityField('beneficiary', isAlwaysTrue), createDisabilityField('partner', hasPartner),
      ...SLOTS.map((childNumber) => createDisabilityField(`child${childNumber}`, hasChild(childNumber))), ...SLOTS.map((adultNumber) => createDisabilityField(`adult${adultNumber}`, hasAdult(adultNumber))),
    ] }] },
    { group: 'Situația', title: 'Ați mai primit astfel de ajutoare?', intro: 'Acum sau în trecut. Dacă cereți pentru altcineva, răspundeți pentru acea persoană.', sections: [{ fields: [
      { key: 'past', type: 'multi', label: 'Bifați tot ce s-a primit', req: true, options: [
        createNoneOption('Niciunul'), createOption('vmi', 'Venit minim de incluziune', 'beneficiary.past.vmi'), createOption('energy', 'Supliment pentru energie', 'beneficiary.past.energy'),
        createOption('heating', 'Ajutor pentru încălzire, în sezonul rece anterior', 'beneficiary.past.heating')] },
      { key: 'pastHeating', type: 'multi', label: 'Ajutorul de încălzire a fost pentru', req: true, show: (answers) => hasChosen(answers, 'past', 'heating'), options: [
        createOption('gas', 'Gaze naturale', 'beneficiary.past.gas'), createOption('thermal', 'Energie termică', 'beneficiary.past.thermal'),
        createOption('solid', 'Lemne, cărbuni', 'beneficiary.past.solid'), createOption('electric', 'Energie electrică', 'beneficiary.past.electric')] },
      createTickedField('pastAny', 'A beneficiat de drepturi de asistență socială', (answers) => !hasChosen(answers, 'past', 'none'), (answers) => Boolean(answers.past?.length), 'beneficiary.past.no', 'beneficiary.past.yes'),
    ] }] },

    { group: 'Locuința', title: 'Cum este locuința?', sections: [{ fields: [
      { key: 'homeModel', type: 'select', label: 'Ce fel de locuință este?', req: true, options: HOMES.map(([homeValue, homeLabel]) => createOption(homeValue, homeLabel, `home.${homeValue}`)) },
      ...showWithin(hasHome, [
        { key: 'rooms', type: 'choice', label: 'Câte camere are?', req: true, options: [...SLOTS.map((roomCount) => createOption(`${roomCount}`, `${roomCount}`, `home.rooms${roomCount}`)), createOption('5', 'Peste 4', 'home.rooms5')] },
        { key: 'tenure', type: 'choice', label: 'A cui este locuința?', req: true, options: [
          createOption('owned', 'Proprietate personală', 'home.owned'), createOption('rented', 'Închiriată, de la stat sau de la un privat', 'home.rented'), createOption('other', 'Altă situație')] },
        { key: 'otherTenure', label: 'Ce situație?', req: true, pdf: 'home.otherTenure', show: (answers) => answers.tenure === 'other' },
        { key: 'acquired', type: 'choice', label: 'Cum a fost dobândită?', req: true, show: (answers) => answers.tenure === 'owned', options: [
          createOption('bought', 'Cumpărată', 'home.bought'), createOption('inherited', 'Moștenită', 'home.inherited'), createOption('other', 'Altfel')] },
        { key: 'otherAcquired', label: 'Cum anume?', req: true, pdf: 'home.otherAcquired', show: (answers) => answers.tenure === 'owned' && answers.acquired === 'other' },
      ]),
      { key: 'sharing', type: 'choice', label: 'Mai locuiește acolo o altă familie sau altă persoană singură?', req: true, options: createNoYesOptions('home.alone', 'home.together') },
    ] }] },
    { group: 'Locuința', title: 'Construcția și asigurarea', show: hasHome, sections: [{ fields: showWithin(hasHome, [
      { key: 'construction', type: 'choice', label: 'Din ce este construită?', req: true, options: [
        createOption('typeA', 'Beton, metal, lemn, piatră sau cărămidă arsă', 'home.typeA', 'Sau alte materiale tratate termic ori chimic. Pe formular: tip A.'),
        createOption('typeB', 'Pereți exteriori din cărămidă nearsă', 'home.typeB', 'Sau alte materiale netratate termic ori chimic. Pe formular: tip B.')] },
      { key: 'insured', type: 'choice', label: 'Locuința este asigurată?', req: true, options: createNoYesOptions('home.insuredNo', 'home.insuredYes') },
      ...showWithin((answers) => answers.insured === 'yes', [
        { key: 'insurer', label: 'Societatea de asigurare', w: 3, req: true, pdf: 'home.insurer' },
        { key: 'policy', label: 'Numărul poliței', w: 3, req: true, pdf: 'home.policy' },
        { key: 'insuredFrom', label: 'Valabilă de la', type: 'date', long: true, w: 3, req: true, pdf: 'home.insuredFrom' },
        { key: 'insuredTo', label: 'Până la', type: 'date', long: true, w: 3, req: true, pdf: 'home.insuredTo', notBefore: 'insuredFrom' },
        { key: 'mandatoryCover', type: 'choice', label: 'Acoperă cutremurul, alunecările de teren și inundațiile?', req: true, options: createNoYesOptions('home.coverNo', 'home.coverYes') }]),
    ]) }] },
    { group: 'Locuința', title: 'Cu ce vă încălziți?', show: hasHome, sections: [
      { fields: showWithin(hasHome, [
        { key: 'heating', type: 'multi', label: 'Locuința se încălzește cu', req: true, options: createSourceOptions('heat') },
        { key: 'invoiceNote', type: 'note', label: 'Codurile de mai jos sunt pe factură.', show: (answers) => wantsHeatingOrEnergy(answers) && ['gas', 'thermal', 'electric'].some((source) => hasChosen(answers, 'heating', source)) }]) },
      { fields: createContractFields('gas', 'Contractul de gaze', true) },
      { fields: createContractFields('thermal', 'Contractul de energie termică', false) },
      { fields: createContractFields('electric', 'Contractul de energie electrică', true) },
      { fields: [{ key: 'otherUse', type: 'multi', label: 'Ce folosiți pentru lumină, gătit, apă caldă și aparate?', req: true, show: combineConditions(hasHome, wantsEnergy), options: createSourceOptions('use') }] },
    ] },

    { group: 'Venituri și bunuri', title: 'Ce venituri a avut familia luna trecută?', sections: [{ fields: [
      { key: 'incomeNote', type: 'note', label: '', text: (answers) => `Scrieți sumele primite în ${getMonthText(answers)}, în lei întregi. Dacă cineva nu a avut venituri, scrieți 0.` },
      ...EARNERS.flatMap(([person, label, applies]) => showWithin(applies, createAmountFields(`${person}_income`, label, ['applicant', 'beneficiary'].includes(person) ? undefined : `${person}.income`, { req: true }))),
      createPrintedField('beneficiaryIncomePrinted', 'Venitul persoanei îndreptățite', 'beneficiary.income', (answers) => parseLei(isForOther(answers) ? answers.beneficiary_income : answers.applicant_income)?.toString()),
      ...showWithin((answers) => ['family', 'other'].includes(answers.role), createAmountFields('extraIncome', 'Alte venituri ale familiei (lei)', undefined, { hint: 'De exemplu pensia de întreținere pentru copii, dacă nu ați pus-o mai sus.' })),
      ...showWithin((answers) => answers.sharing === 'yes', createAmountFields('sharedIncome', 'Venitul din gospodărirea împreună cu cealaltă familie sau persoană (lei pe lună)', 'income.shared', { w: 6, req: true })),
      { key: 'totalNote', type: 'note', label: '', text: (answers) => {
        const unreadableAmount = [...EARNERS.filter(([, , applies]) => applies(answers)).map(([person]) => answers[`${person}_income`]), answers.extraIncome, answers.sharedIncome]
          .find((typedAmount) => typedAmount && parseLei(typedAmount) === undefined);
        const totalIncome = getTotalIncome(answers);
        return unreadableAmount ? `Nu putem citi suma „${unreadableAmount}”. Scrieți doar cifre, de exemplu 2500.`
          : totalIncome === undefined ? 'Totalul îl calculăm noi.' : `Total trecut pe formular: ${totalIncome} lei.`;
      } },
      { key: 'exceptions', type: 'note', label: 'Conform formularului, nu se socotesc, printre altele: alocația de stat pentru copii, bursele, prestațiile sociale pentru persoanele cu handicap (Legea 448/2006), banii câștigați ca zilier sau prestator casnic, ajutorul de încălzire și ajutoarele de urgență. Lista completă este la pagina 8 a cererii.' },
      createPrintedField('totalIncomePrinted', 'Venitul total', 'income.total', (answers) => getTotalIncome(answers)?.toString()),
      createPrintedField('incomeMonth', 'Luna veniturilor', 'income.month', (answers) => getPreviousMonth(answers)?.month),
      createPrintedField('incomeMonthYear', 'Luna și anul veniturilor', 'month', (answers) => (getPreviousMonth(answers) ? getMonthText(answers) : undefined)),
    ] }] },
    { group: 'Venituri și bunuri', title: 'Are cineva din familie ceva din listă?', intro: 'În proprietate, închiriere, concesiune sau arendă. Răspunsul este o declarație pe propria răspundere.', sections: [{ fields: [
      { key: 'assets', type: 'multi', label: 'Bifați tot ce se potrivește', req: true, options: [
        createNoneOption('Nimic din listă'),
        createOption('buildings', 'Altă clădire sau locuință', 'assets.buildings', 'În afara celei în care locuiți.'),
        createOption('land', 'Teren mare în intravilan', 'assets.land', 'Peste 1.200 mp la oraș sau 2.500 mp la sat, în afara terenului casei și al curții.'),
        createOption('newCar', 'Mașină mai nouă de 10 ani', 'assets.newCar', 'Cu drept de circulație. Nu bifați dacă transportă persoana cu handicap din familie.'),
        createOption('oldVehicles', 'Mai multe vehicule mai vechi de 10 ani', 'assets.oldVehicles', 'Cel puțin două, cu drept de circulație. Unul singur nu se bifează.'),
        createOption('boat', 'Șalupă, barcă cu motor, iaht sau altă ambarcațiune', 'assets.boat', 'Nu bifați dacă locuiți în Delta Dunării și vă trebuie pentru transport.'),
        createOption('farming', 'Venituri impozabile din agricultură, silvicultură sau piscicultură'),
        createOption('savings', 'Economii mari în bancă', 'bankSavings', 'Conturi sau depozite care adună peste 3 câștiguri salariale medii brute, conform legii asigurărilor sociale de stat. Suma o aflați de la instituție.')] },
      createTickedField('ownsAssets', 'Deține bunuri din listă', (answers) => ASSETS.some((asset) => hasChosen(answers, 'assets', asset)), (answers) => Boolean(answers.assets?.length), 'assets.no', 'assets.yes'),
      createTickedField('farmIncome', 'Venituri din agricultură', (answers) => hasChosen(answers, 'assets', 'farming'), (answers) => Boolean(answers.assets?.length), 'farm.no', 'farm.yes'),
    ] }] },

    { group: 'Final', title: 'Cum doriți să primiți banii?', show: isPaidDirectly, sections: [{ fields: showWithin(isPaidDirectly, [
      { key: 'payment', type: 'choice', label: 'Doresc banii', req: true, options: [createOption('bank', 'În cont bancar', 'pay.bank'), createOption('post', 'Prin mandat poștal', 'pay.post')] },
      ...showWithin((answers) => answers.payment === 'bank', [
        { key: 'iban', label: 'IBAN', req: true, check: 'iban', pdf: 'pay.iban', hint: 'Îl găsiți în aplicația băncii. Începe cu RO.', fills: (iban) => ({ bankName: getBankFromIban(iban) }) },
        { key: 'bankName', label: 'Banca', req: true, pdf: 'pay.bankName' },
        { key: 'accountIsMine', type: 'check', label: 'Contul este pe numele meu' },
        { key: 'accountHolder', label: 'Pe numele cui este contul?', req: true, pdf: 'pay.holder',
          derive: { when: (answers) => Boolean(answers.accountIsMine), get: (answers) => [answers.applicant_lastName, answers.applicant_firstName].filter(Boolean).join(' ') || undefined } }]),
    ]) }] },
    { group: 'Final', title: 'Ce acorduri dați?', intro: 'Formularul cere două acorduri. Bifați-le pe cele cu care sunteți de acord.', sections: [{ fields: [
      { key: 'consent', type: 'multi', label: 'Sunt de acord cu', req: true, options: [
        createOption('processing', 'Prelucrarea datelor mele personale', 'consent.processing', 'Pentru acordarea venitului minim de incluziune, a altor drepturi complementare sau sociale și pentru statistică.'),
        createOption('retrieval', 'Preluarea de date despre mine și familia mea', 'consent.retrieval', 'Date și informații pentru acordarea venitului minim de incluziune.'),
        createNoneOption('Nu sunt de acord cu niciunul')] }] }] },
    { group: 'Final', title: 'Descărcați cererea', final: true, sections: [{ title: 'Ultimele detalii', fields: [
      { key: 'signedOn', type: 'date', long: true, label: 'Data semnării', req: true, pdf: 'signedOn' },
      { key: 'monthNote', type: 'note', label: '', show: (answers) => Boolean(getPreviousMonth(answers)), text: (answers) => `Pe cerere, veniturile sunt trecute pentru ${getMonthText(answers)}, luna dinaintea semnării.` },
      createPrintedField('signedName', 'Numele solicitantului', 'signedName', (answers) => [answers.applicant_lastName, answers.applicant_firstName].filter(Boolean).join(' ') || undefined),
    ] }] },
  ],
  after: () => ['Citiți cererea, apoi tipăriți-o și semnați-o la pagina 10. Este o declarație pe propria răspundere.',
    'Pe prima pagină rămâne liber rândul „Unitatea administrativ-teritorială”. Întrebați instituția dacă îl completați dvs.'],
  attachments: (answers) => {
    const attachmentList = [isForSelf(answers) ? 'Copie după actul dvs. de identitate' : 'Copie după actul de identitate al persoanei pentru care cereți ajutorul'];
    if (hasPartner(answers) || countMembers(answers, 'children') || countMembers(answers, 'adults')) attachmentList.push('Copii după actele de identitate sau certificatele de naștere ale celorlalți membri ai familiei');
    if (getDisabilities(answers).some((person) => person !== 'none')) attachmentList.push('Acte doveditoare pentru gradul de dizabilitate');
    if (wantsVmi(answers)) attachmentList.push('Pentru venitul minim de incluziune, DAS Iași cere și: declarație pe propria răspundere, angajament de plată, adeverințe de venit, dovada școlarizării pentru copiii de 3–16 ani, acte pentru locuință și facturi la energie');
    return attachmentList;
  },
  unused: ['administrativeUnit'],
};

export default form;

/**
 * Reads a typed amount as whole lei, since the paper wants whole lei.
 */
export function parseLei(
  /** What the user typed, e.g. "2.500" or "2500,50 lei". */
  typed: unknown,
): number | undefined {
  const amount = parseAmount(typed);
  return amount === undefined ? undefined : Math.round(amount);
}

/**
 * Finds the month before the signing date, the month the income is declared for.
 */
export function getPreviousMonth(
  /** The user's answers; only the signing date is read. */
  answers: Data,
): { month: string; year: number } | undefined {
  if (!answers.signedOn || validateDate(answers.signedOn)) return undefined;
  const [signedYear, signedMonth] = answers.signedOn.split('-').map(Number);
  return signedMonth === 1 ? { month: MONTHS[11], year: signedYear - 1 } : { month: MONTHS[signedMonth - 2], year: signedYear };
}

/**
 * Adds up the family's income; undefined until every adult's income is a valid amount.
 */
export function getTotalIncome(
  /** The user's answers. */
  answers: Data,
): number | undefined {
  const incomeAmounts = EARNERS.filter(([, , applies]) => applies(answers)).map(([person]) => parseLei(answers[`${person}_income`]));
  if (answers.role !== 'own' && answers.extraIncome) incomeAmounts.push(parseLei(answers.extraIncome));
  return incomeAmounts.some((amount) => amount === undefined) ? undefined : incomeAmounts.reduce<number>((total, amount) => total + amount!, 0);
}

function createNoneOption(label: string): Option {
  return { ...createOption('none', label), exclusive: true };
}

// ---- Who is in the application

/**
 * Builds a condition: the family includes members of the given kind.
 */
function hasMember(
  /** The `members` option to look for: 'partner', 'children' or 'adults'. */
  kind: string,
): When {
  return (answers) => ['family', 'other'].includes(answers.role) && hasChosen(answers, 'members', kind);
}

/**
 * Counts the children or other adults in the family, also when there are more than the paper has room for.
 */
function countMembers(
  /** The user's answers. */
  answers: Data,
  /** Which members to count. */
  kind: 'children' | 'adults',
): number {
  return !hasMember(kind)(answers) ? 0 : answers[`${kind}Count`] === 'more' ? Number(answers[`${kind}Total`]) || 5 : Number(answers[`${kind}Count`]) || 1;
}

function hasChild(childNumber: number): When {
  return (answers) => childNumber <= countMembers(answers, 'children');
}

function hasAdult(adultNumber: number): When {
  return (answers) => adultNumber <= countMembers(answers, 'adults');
}

// ---- Building blocks

/**
 * Limits questions, worked-out answers included, to when they apply.
 */
function showWithin(
  /** When the questions apply. */
  when: When,
  /** The questions to limit. */
  fields: Field[],
): Field[] {
  return fields.map((field): Field => ({
    ...field,
    show: field.show ? combineConditions(when, field.show) : when,
    derive: field.derive && { when: field.derive.when, get: (answers) => (when(answers) ? field.derive!.get(answers) : undefined) },
  }));
}

/**
 * Creates an answer that is never asked, only worked out and printed.
 */
function createPrintedField(
  /** Key of the worked-out answer. */
  key: string,
  /** Label shown in summaries. */
  label: string,
  /** Where it is printed. */
  pdf: Target,
  /** Works the printed text out from the answers. */
  getPrintedText: (answers: Data) => string | undefined,
): Field {
  return { key, label, pdf, derive: { when: isAlwaysTrue, get: getPrintedText } };
}

/**
 * Creates a date question plus its printed form for the paper's 8 boxes (DDMMYYYY).
 */
function createBoxedDateFields(
  /** Key of the date question. */
  key: string,
  /** Label of the date question. */
  label: string,
  /** Where the boxed date is printed. */
  pdf: Target,
  /** Extra settings for the date question. */
  fieldOverrides: Partial<Field> = {},
): Field[] {
  return [
    { key, label, type: 'date', ...fieldOverrides },
    createPrintedField(`${key}Printed`, label, pdf, (answers) => (answers[key] && !validateDate(answers[key]) ? answers[key].split('-').reverse().join('') : undefined)),
  ];
}

/**
 * Creates an amount question plus, when it goes on paper, its whole-lei printed form.
 */
function createAmountFields(
  /** Key of the amount question. */
  key: string,
  /** Label of the amount question. */
  label: string,
  /** Where the whole-lei amount is printed; undefined when it is not printed on its own. */
  pdf: Target | undefined,
  /** Extra settings for the amount question. */
  fieldOverrides: Partial<Field> = {},
): Field[] {
  return [
    { key, label, numeric: true, check: 'amount', w: 3, ...fieldOverrides },
    ...(pdf ? [createPrintedField(`${key}Printed`, label, pdf, (answers) => parseLei(answers[key])?.toString())] : []),
  ];
}

/**
 * Creates a Nu/Da pair on paper, answered through a shared checklist. Nothing is ticked until the list is answered.
 */
function createTickedField(
  /** Key of the worked-out answer. */
  key: string,
  /** Label shown in summaries. */
  label: string,
  /** Whether the checklist holds the item, which ticks Da. */
  isListed: When,
  /** Whether the checklist was answered at all. */
  isAnswered: When,
  /** Checkbox for Nu. */
  noTarget?: string,
  /** Checkbox for Da. */
  yesTarget?: string,
): Field {
  return {
    key, label, type: 'choice', options: createNoYesOptions(noTarget, yesTarget),
    derive: { when: isAlwaysTrue, get: (answers) => (isAnswered(answers) ? (isListed(answers) ? 'yes' : 'no') : undefined) },
  };
}

// ---- A person

function suggestSurnames(lastName: string) {
  return Object.fromEntries(SLOTS.map((childNumber) => [`child${childNumber}_lastName`, lastName]));
}

function createNameFields(person: string): Field[] {
  return [
    { key: `${person}_lastName`, label: 'Nume', w: 3, req: true, pdf: `${person}.lastName`, auto: person === 'applicant' ? 'family-name' : undefined,
      fills: person === 'applicant' ? (lastName, answers) => (isForOther(answers) ? {} : suggestSurnames(lastName)) : person === 'beneficiary' ? suggestSurnames : undefined },
    { key: `${person}_firstName`, label: 'Prenume', w: 3, req: true, pdf: `${person}.firstName`, auto: person === 'applicant' ? 'given-name' : undefined },
  ];
}

function createCitizenshipFields(person: string): Field[] {
  return [
    { key: `${person}_citizenship`, label: 'Cetățenie', type: 'choice', req: true, options: [
      createOption('ro', 'Română', `${person}.citizenRo`), createOption('eu', 'Din UE', `${person}.citizenEu`), createOption('nonEu', 'Din afara UE', `${person}.citizenNonEu`)] },
    { key: `${person}_country`, label: 'Țara', req: true, pdf: `${person}.country`, show: (answers) => ['eu', 'nonEu'].includes(answers[`${person}_citizenship`]) },
  ];
}

function createIdDocumentFields(person: string): Field[] {
  return [
    { key: `${person}_cnp`, label: 'CNP', req: (answers) => !['eu', 'nonEu'].includes(answers[`${person}_citizenship`]), check: 'cnp', numeric: true, pdf: `${person}.cnp` },
    { key: `${person}_docType`, label: 'Tipul actului', type: 'select', req: true, pdf: `${person}.docType`, groups: [
      ['Cetățeni români', person === 'beneficiary' ? [...ROMANIAN_IDS, BIRTH_CERTIFICATE] : ROMANIAN_IDS],
      ['Cetățeni UE, SEE sau Elveția', DOCS_EU], ['Cetățeni străini sau apatrizi', DOCS_FOREIGN]] },
    { key: `${person}_docSeries`, label: 'Seria', w: 2, req: (answers) => ['CI', 'BI'].includes(answers[`${person}_docType`]), pdf: `${person}.docSeries`, hint: 'Ex.: MZ' },
    { key: `${person}_docNumber`, label: 'Numărul', w: 4, req: true, pdf: `${person}.docNumber`, hint: 'Ex.: 123456' },
    { key: `${person}_issuedBy`, label: 'Emis de', w: 3, req: true, pdf: `${person}.issuedBy`, hint: 'Ex.: SPCLEP Iași' },
    ...createBoxedDateFields(`${person}_issuedOn`, 'Data emiterii', `${person}.issuedOn`, { w: 3, req: true, hint: 'Pe buletin: prima dată de la „Valabilitate”' }),
  ];
}

function createAddressQuestions(person: string): Field[] {
  const addressFields = createAddressFields(person, { county: `${person}.county`, city: `${person}.locality`, sector: `${person}.sector`, street: `${person}.street`,
    number: `${person}.number`, building: `${person}.building`, entrance: `${person}.entrance`, apartment: `${person}.apartment` });
  addressFields.splice(-1, 0, { key: `${person}_floor`, label: 'Etaj', w: 2, pdf: `${person}.floor` });
  return addressFields;
}

function createPhoneFields(person: string): Field[] {
  return [
    { key: `${person}_mobile`, label: 'Telefon mobil', req: person === 'applicant', check: 'phone', tel: true, pdf: `${person}.mobile`, auto: person === 'applicant' ? 'tel' : undefined },
    { key: `${person}_hasLandline`, type: 'check', label: person === 'applicant' ? 'Am și telefon fix' : 'Are și telefon fix' },
    { key: `${person}_phone`, label: 'Telefon fix', check: 'phone', tel: true, pdf: `${person}.phone`, show: (answers) => Boolean(answers[`${person}_hasLandline`]) },
  ];
}

function createOccupationFields(person: string): Field[] {
  return [
    { key: `${person}_education`, label: 'Ultimele studii absolvite', type: 'choice', req: true, options: EDUCATION.map(([educationValue, educationLabel]) => createOption(educationValue, educationLabel, `${person}.${educationValue}`)) },
    { key: `${person}_occupation`, label: 'Ocupația (bifați tot ce se potrivește)', type: 'multi', req: true,
      options: [...OCCUPATIONS.map(([occupationValue, occupationLabel]) => createOption(occupationValue, occupationLabel, `${person}.${occupationValue}`)), createOption('other', 'Altceva', undefined, 'De exemplu casnic(ă) sau fără loc de muncă.')] },
    { key: `${person}_otherOccupation`, label: 'Ce anume?', req: true, pdf: `${person}.otherOccupation`, show: (answers) => hasChosen(answers, `${person}_occupation`, 'other') },
  ];
}

/**
 * Chapter 2: repeats the applicant, unless they apply for someone else.
 */
function createBeneficiaryFields(
  /** The beneficiary's questions. */
  fields: Field[],
  /** When the answers are copied from the applicant's. */
  isCopied: When = isForSelf,
): Field[] {
  return showWithin(isForOther, mirrorFieldsFrom(isCopied, 'applicant', /^beneficiary/, fields));
}

// ---- Children and other adults

function createChildStep(childNumber: number): Step {
  const person = `child${childNumber}`;
  const isInSchool: When = (answers) => ['grades1to8', 'grades9to12'].includes(answers[`${person}_school`]);
  return {
    group: 'Familia', title: childNumber === 1 ? 'Datele copilului' : `Datele copilului ${childNumber}`, intro: 'Le găsiți în certificatul de naștere sau în buletin.', show: hasChild(childNumber),
    sections: [{ fields: showWithin(hasChild(childNumber), [
      ...createNameFields(person),
      { key: `${person}_cnp`, label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: `${person}.cnp` },
      { key: `${person}_docType`, label: 'Tipul actului', type: 'select', req: true, pdf: `${person}.docType`, groups: [['Cel mai des', [BIRTH_CERTIFICATE]], ['Cetățeni români', ROMANIAN_IDS],
        ['Cetățeni UE, SEE sau Elveția', DOCS_EU], ['Cetățeni străini sau apatrizi', DOCS_FOREIGN]] },
      { key: `${person}_docSeries`, label: 'Seria', w: 2, pdf: `${person}.docSeries` },
      { key: `${person}_docNumber`, label: 'Numărul', w: 4, req: true, pdf: `${person}.docNumber` },
      { key: `${person}_relation`, label: 'Legătura cu persoana care primește ajutorul', type: 'select', req: true, options: RELATIONS.map(([relationValue, relationLabel]) => createOption(relationValue, relationLabel, `${person}.${relationValue}`)) },
      { key: `${person}_school`, label: 'Merge la școală?', type: 'select', req: true, options: [
        createOption('noSchool', 'Nu merge la grădiniță sau la școală', `${person}.noSchool`), createOption('preschool', 'La grădiniță (preșcolar)', `${person}.preschool`),
        createOption('grades1to8', 'Elev, clasele I–VIII', `${person}.grades1to8`), createOption('grades9to12', 'Elev, clasele IX–XII', `${person}.grades9to12`)] },
      { key: `${person}_schoolName`, label: 'Școala', w: 3, req: true, pdf: `${person}.school`, show: isInSchool, hint: 'Numărul sau numele școlii.' },
      { key: `${person}_schoolPlace`, label: 'Localitatea școlii', w: 3, req: true, pdf: `${person}.schoolPlace`, show: isInSchool },
    ]) }],
  };
}

function createAdultSteps(adultNumber: number): Step[] {
  const person = `adult${adultNumber}`;
  const wasAbroad: When = (answers) => answers[`${person}_abroad`] === 'yes';
  const hasSecondStay: When = (answers) => wasAbroad(answers) && Boolean(answers[`${person}_abroadMore`]);
  const adultInTitle = adultNumber === 1 ? 'celuilalt adult din familie' : `adultului ${adultNumber} din familie`;
  return [
    { group: 'Familia', title: `Datele ${adultInTitle}`, intro: 'Exact ca în buletin.', show: hasAdult(adultNumber),
      sections: [{ fields: showWithin(hasAdult(adultNumber), [...createNameFields(person), ...createCitizenshipFields(person), ...createIdDocumentFields(person)]) }] },
    { group: 'Familia', title: `Situația ${adultInTitle}`, show: hasAdult(adultNumber), sections: [{ fields: showWithin(hasAdult(adultNumber), [
      ...createOccupationFields(person),
      { key: `${person}_abroad`, label: 'A locuit în străinătate în ultimii 2 ani?', type: 'choice', req: true, options: createNoYesOptions(`${person}.abroadNo`, `${person}.abroadYes`) },
      { key: `${person}_abroadYears1`, label: 'În ce ani?', w: 3, req: true, pdf: `${person}.abroadYears1`, show: wasAbroad, hint: 'Ex.: 2025 – 2026' },
      { key: `${person}_abroadCountry1`, label: 'În ce țară?', w: 3, req: true, pdf: `${person}.abroadCountry1`, show: wasAbroad },
      { key: `${person}_abroadMore`, label: 'A locuit și în altă țară', type: 'check', show: wasAbroad },
      { key: `${person}_abroadYears2`, label: 'În ce ani?', w: 3, req: true, pdf: `${person}.abroadYears2`, show: hasSecondStay },
      { key: `${person}_abroadCountry2`, label: 'În ce țară?', w: 3, req: true, pdf: `${person}.abroadCountry2`, show: hasSecondStay },
    ]) }] },
  ];
}

// ---- Disability

/**
 * Lists the disability ticks that still apply after the family changed.
 */
function getDisabilities(
  /** The user's answers. */
  answers: Data,
): string[] {
  return DISABILITY.filter((option) => (!option.show || option.show(answers)) && hasChosen(answers, 'disability', option.value)).map((option) => option.value);
}

/**
 * Creates the Nu/Da disability pair the paper has for one person, answered by the family-wide checklist.
 */
function createDisabilityField(
  /** The person, e.g. 'partner' or 'child2'. */
  person: string,
  /** When this person is in the application. */
  applies: When,
): Field {
  return createTickedField(`${person}_disability`, 'Grad de dizabilitate',
    (answers) => getDisabilities(answers).includes(person) || (person === 'beneficiary' && getDisabilities(answers).includes('applicant')),
    (answers) => applies(answers) && getDisabilities(answers).length > 0, `${person}.disabilityNo`, `${person}.disabilityYes`);
}

// ---- Home and heating

function createSourceOptions(targetPrefix: string): Option[] {
  return SOURCES.map(([sourceValue, sourceLabel, hint]) => createOption(sourceValue, sourceLabel, `${targetPrefix}.${sourceValue}`, hint));
}

/**
 * Creates the supplier contract questions for one heating source, asked when the home is heated with it.
 */
function createContractFields(
  /** The heating source, e.g. 'gas'. */
  source: string,
  /** Heading of the questions. */
  title: string,
  /** Whether the paper also asks for the consumption place code (CLC). */
  hasClc: boolean,
): Field[] {
  return showWithin((answers) => hasHome(answers) && wantsHeatingOrEnergy(answers) && hasChosen(answers, 'heating', source), [
    { key: `${source}_heading`, type: 'heading', label: title },
    { key: `${source}_supplier`, label: 'Furnizorul', req: true, pdf: `heat.${source}Supplier`, suggest: source === 'thermal' ? undefined : SUPPLIERS },
    { key: `${source}_code`, label: hasClc ? 'Codul de client' : 'Codul titularului de contract', w: hasClc ? 3 : 6, req: true, pdf: `heat.${source}Code` },
    ...(hasClc ? [{ key: `${source}_clc`, label: 'Codul locului de consum (CLC)', w: 3, req: true, pdf: `heat.${source}Clc` } satisfies Field] : []),
  ]);
}

// ---- Income

function getMonthText(answers: Data): string {
  const previousMonth = getPreviousMonth(answers);
  return previousMonth ? `${previousMonth.month} ${previousMonth.year}` : 'luna dinaintea cererii';
}

function createOccupationSection(person: string, headingFields: Field[], show: When): Section {
  return { fields: showWithin(show, [...headingFields, ...createOccupationFields(person)]) };
}

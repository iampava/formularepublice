// Constanța: taking a vehicle off the local tax records, for natural persons who sold, scrapped or otherwise lost it.
// Source: https://www.spit-ct.ro/documente-declarare-persoane-fizice/
// (Declaratie-pentru-scoaterea-din-evidenta-a-mijloacelor-de-transport-PF-Formular-tipizat.pdf), which also lists the papers to bring.
// The first block of the paper is the owner. The second one ("reprezentată prin") is only filled in for a proxy.
// The paper has printed words to choose from instead of tick boxes: the chosen one is underlined.

import { createAddressFields, isAlwaysTrue, combineConditions, isInBucharest, showOnlyWhen, createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, When } from '@formulare/engine/types';

const isRepresented: When = (answers) => Boolean(answers.represented);
const isSold: When = (answers) => answers.reason === 'sold';
const isTrailer: When = (answers) => answers.kind === 'trailer';
const hasEngine: When = (answers) => answers.kind === 'motor';

/** SPIT's list of papers that prove what happened. */
const PROOF_BY_REASON: Record<string, string> = {
  sold: 'Actul de înstrăinare (de exemplu contractul de vânzare-cumpărare), în original și 4 copii',
  scrapped: 'Dovada dezmembrării, casării sau predării la o unitate specializată (certificatul de distrugere), sau dovada retragerii definitive din circulație, în original și copie',
  stolen: 'Dovada furtului, în original și copie',
  exported: 'Dovada scoaterii definitive din România, în original și copie',
};

const form: Form = {
  prepare: ['Buletinul', 'Cartea de identitate și talonul mașinii', 'Actul care dovedește ce s-a întâmplat, de exemplu contractul de vânzare', 'Dacă ați vândut-o: numele și adresa cumpărătorului'],
  fileName: (answers) => `scoatere-din-evidenta-auto-${answers.owner_name || 'declaratie'}`,
  defaults: () => ({}),
  unused: [
    'registration_number', 'registration_date', // filled in by the tax office
    'company_name', // for companies
    'owner_country', 'proxy_country', // after the printed "ROMÂNIA/": only for addresses abroad
    'signature', // by hand
  ],
  steps: [
    {
      group: 'Ce s-a întâmplat', title: 'De ce scoateți mașina din evidență?',
      sections: [
        { fields: [
          { key: 'reason', type: 'choice', label: 'Ce s-a întâmplat cu ea?', req: true, options: [
            createOption('sold', 'Am vândut-o sau am donat-o', undefined, 'Pe formular: „înstrăinare”'),
            createOption('scrapped', 'Am dat-o la dezmembrat', undefined, 'Pe formular: „scoatere din funcțiune”'),
            createOption('stolen', 'Mi-a fost furată'),
            createOption('exported', 'Am scos-o definitiv din țară'),
            createOption('leasingEnded', 'Contractul de leasing s-a încheiat mai devreme'),
            createOption('moved', 'Mi-am schimbat domiciliul', undefined, 'SPIT are și un formular separat pentru asta: „Cerere transfer auto”'),
          ] },
          createUnderlineField('sold', 35.7, isSold),
          createUnderlineField('scrapped', 74, (answers) => answers.reason === 'scrapped'),
          createUnderlineField('stolen', 24.2, (answers) => answers.reason === 'stolen'),
          createUnderlineField('exported', 89.6, (answers) => answers.reason === 'exported'),
          createUnderlineField('leasing_ended', 176.4, (answers) => answers.reason === 'leasingEnded'),
          createUnderlineField('moved', 74.1, (answers) => answers.reason === 'moved'),
          { key: 'since', label: 'Când s-a întâmplat?', type: 'date', long: true, w: 3, req: true, pdf: 'since',
            fills: (sinceDate, answers): Record<string, string> => (isSold(answers) ? { documentDate: sinceDate } : {}) },
        ] },
      ],
    },
    {
      group: 'Ce s-a întâmplat', title: 'Cu ce act dovediți?',
      sections: [{ fields: [
        { key: 'proof', type: 'note', label: '', show: (answers) => Boolean(PROOF_BY_REASON[answers.reason]), text: (answers) => `SPIT cere: ${PROOF_BY_REASON[answers.reason].charAt(0).toLowerCase()}${PROOF_BY_REASON[answers.reason].slice(1)}.` },
        { key: 'documentNumber', label: 'Numărul actului', w: 3, pdf: 'document_number', hint: 'Lăsați gol dacă nu are număr.' },
        { key: 'documentDate', label: 'Data actului', type: 'date', long: true, w: 3, req: true, pdf: 'document_date' },
        { key: 'deregistered', type: 'check', label: 'Am și certificat de radiere' },
        ...showOnlyWhen((answers) => Boolean(answers.deregistered), [
          { key: 'deregistrationNumber', label: 'Numărul certificatului de radiere', w: 3, req: true, pdf: 'deregistration_number' },
          { key: 'deregistrationDate', label: 'Data certificatului de radiere', type: 'date', long: true, w: 3, req: true, pdf: 'deregistration_date' },
        ]),
      ] }],
    },
    {
      group: 'Mașina', title: 'Despre ce vehicul este vorba?', intro: 'Găsiți datele în cartea de identitate a vehiculului.',
      sections: [{ fields: [
        { key: 'kind', type: 'choice', label: 'Ce fel de vehicul este?', req: true, options: [createOption('motor', 'Mașină sau alt vehicul cu motor'), createOption('trailer', 'Remorcă')] },
        { key: 'make', label: 'Marca', w: 3, req: true, pdf: 'make', hint: 'Ex.: Dacia Logan' },
        { key: 'acquiredOn', label: 'De când o aveați?', type: 'date', long: true, w: 3, req: true, pdf: 'acquired_on', hint: 'Data la care ați cumpărat-o sau ați primit-o' },
        { key: 'chassisNumber', label: 'Seria de șasiu', req: true, pdf: 'chassis_number', hint: 'Se mai numește număr de identificare sau VIN. De obicei are 17 caractere.' },
        { key: 'engineNumber', label: 'Seria motorului', w: 3, pdf: 'engine_number', show: hasEngine },
        { key: 'engineCapacity', label: 'Capacitatea cilindrică (cm³)', w: 3, check: 'number', numeric: true, pdf: 'engine_capacity', show: hasEngine, hint: 'Ex.: 1461' },
        { key: 'loadCapacity', label: 'Capacitatea (tone)', w: 3, req: true, check: 'number', pdf: 'load_capacity', show: isTrailer, hint: 'Ex.: 0,75' },
      ] }],
    },
    {
      group: 'Mașina', title: 'Cine este noul proprietar?', show: isSold,
      sections: [{ fields: showOnlyWhen(isSold, [
        { key: 'buyer_name', label: 'Numele și prenumele', req: true, pdf: 'buyer_name', hint: 'Sau numele firmei' },
        ...createAddressFields('buyer', { county: 'x', city: 'buyer_city', sector: 'x', street: 'buyer_street', number: 'buyer_number', building: 'buyer_building', entrance: 'buyer_entrance', apartment: 'buyer_apartment' })
          .flatMap((field): Field[] => {
            if (field.pdf === 'x') return [{ ...field, pdf: undefined }];
            if (field.key === 'buyer_city') return [{ ...field, derive: { when: combineConditions(isSold, isBucharestCounty('buyer')), get: () => 'București' } }];
            if (field.key === 'buyer_street') return [{ ...field, req: false, hint: 'Lăsați gol dacă localitatea nu are străzi.' }];
            if (field.key === 'buyer_apartment') return [{ key: 'buyer_floor', label: 'Etaj', w: 2, pdf: 'buyer_floor' }, field];
            return [field];
          }),
      ]).concat(createWrittenField('buyerCountyOrSector', 'Județul/sectorul', 'buyer_county_or_sector', (answers) => {
        if (!isSold(answers)) return undefined;
        return isInBucharest('buyer')(answers) && answers.buyer_sector ? `Sector ${answers.buyer_sector}` : answers.buyer_county;
      })) }],
    },
    {
      group: 'Datele dvs.', title: 'Cine sunteți?',
      sections: [
        { fields: [
          { key: 'owner_name', label: 'Numele și prenumele', req: true, pdf: 'owner_name', auto: 'name', hint: 'Ca în buletin' },
          { key: 'owner_cnp', label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: 'owner_cnp' },
          ...createIdCardFields('owner'),
          { key: 'owner_phone', label: 'Telefon', w: 3, check: 'phone', tel: true, auto: 'tel', pdf: 'owner_phone' },
          { key: 'owner_email', label: 'E-mail', w: 3, check: 'email', auto: 'email', pdf: 'owner_email' },
          { key: 'capacity', type: 'choice', label: 'Ce sunteți pentru acest vehicul?', req: true, show: (answers) => !isRepresented(answers), options: [createOption('owner', 'Proprietar'), createOption('coowner', 'Coproprietar'), createOption('heir', 'Moștenitor')] },
          createUnderlineField('owner', 33.2, (answers) => !isRepresented(answers) && answers.capacity === 'owner'),
          createUnderlineField('coowner', 40.7, (answers) => !isRepresented(answers) && answers.capacity === 'coowner'),
          createUnderlineField('heir', 36.6, (answers) => !isRepresented(answers) && answers.capacity === 'heir'),
          createUnderlineField('proxy', 40, isRepresented),
        ] },
        { fields: [
          { key: 'represented', type: 'check', label: 'Completez pentru altcineva, ca împuternicit', hint: 'Scrieți aici și la adresă datele proprietarului. Pe ale dvs. le cerem separat, la final.' },
        ] },
      ],
    },
    {
      group: 'Datele dvs.', title: 'Unde locuiți?', intro: 'Adresa din buletin. Dacă ați bifat că sunteți împuternicit, adresa proprietarului.',
      sections: [{ fields: createAddressQuestions('owner', isAlwaysTrue, true) }],
    },
    {
      group: 'Împuternicitul', title: 'Cine este împuternicitul?', show: isRepresented,
      sections: [{ fields: showOnlyWhen(isRepresented, [
        { key: 'proxy_name', label: 'Numele și prenumele împuternicitului', req: true, pdf: 'proxy_name' },
        { key: 'proxy_cnp', label: 'CNP-ul împuternicitului', req: true, check: 'cnp', numeric: true, pdf: 'proxy_cnp' },
        ...createIdCardFields('proxy'),
        { key: 'proxy_phone', label: 'Telefon', w: 3, check: 'phone', tel: true, pdf: 'proxy_phone' },
        { key: 'proxy_email', label: 'E-mail', w: 3, check: 'email', pdf: 'proxy_email' },
      ]) }],
    },
    {
      group: 'Împuternicitul', title: 'Ce adresă are împuternicitul?', show: isRepresented,
      sections: [{ fields: createAddressQuestions('proxy', isRepresented) }],
    },
    { group: 'Gata', title: 'Descărcați declarația', final: true, sections: [] },
  ],
  after: (answers) => [
    'Tipăriți declarația și semnați-o. Variantele alese de dvs. sunt subliniate în text.',
    'Pe fiecare copie atașată scrieți „Conform cu originalul” și semnați.',
    'Depuneți-o la Serviciul Public de Impozite și Taxe (SPIT) Constanța, împreună cu documentele de mai jos. „Nr.” din colțul de sus rămâne gol.',
    ...(answers.reason === 'scrapped' ? ['Nu mai aveți dovada dezmembrării? SPIT cere atunci o declarație pe propria răspundere despre cum s-a pierdut documentul. În acest caz mașina se scoate din evidență de la 1 ianuarie al anului următor și numai dacă impozitul pe ea este plătit integral.'] : []),
  ],
  attachments: (answers) => [
    ...(PROOF_BY_REASON[answers.reason] ? [PROOF_BY_REASON[answers.reason]] : ['Actul trecut în declarație']),
    ...(isSold(answers) ? [
      'Certificatul de atestare fiscală eliberat pentru vânzare, în copie. Nu este necesar dacă ați folosit contractul tipizat ITL-054',
      'Certificatul de atestare fiscală al cumpărătorului, de la primăria localității în care are domiciliul',
    ] : []),
    ...(answers.deregistered ? ['Certificatul de radiere'] : []),
    ...(!isRepresented(answers) && answers.capacity === 'heir' ? ['Certificatul de moștenitor'] : []),
    'Cărțile de identitate ale proprietarilor',
    'Certificatul de căsătorie, dacă este cazul',
    'Cartea de identitate și certificatul de înmatriculare (talonul) ale vehiculului',
    ...(isRepresented(answers) ? ['Împuternicirea și cartea de identitate a împuternicitului'] : []),
  ],
};

export default form;

/**
 * An answer that is only written on paper, never asked.
 */
function createWrittenField(
  /** The key of the answer. */
  key: string,
  /** What the answer is, for the summary. */
  label: string,
  /** Where it goes on the PDF. */
  pdf: string,
  /** Works out the text from the user's answers. */
  getValue: (answers: Data) => string | undefined,
): Field {
  return { key, label, pdf, derive: { when: isAlwaysTrue, get: getValue } };
}

/**
 * Underlines a printed word. "_" is about 5.8 points wide and shrinks to fit.
 */
function createUnderlineField(
  /** The printed word, as named in layout.json after `underline_`. */
  word: string,
  /** The width of the printed word, in points. */
  wordWidth: number,
  /** When the word is the chosen one. */
  when: When,
): Field {
  return createWrittenField(`underline_${word}`, 'Varianta subliniată', `underline_${word}`, (answers) => (when(answers) ? '_'.repeat(Math.ceil(wordWidth / 5.8)) : undefined));
}

/**
 * An address with floor, village and postcode, in one screen. In Bucharest the city is not asked again.
 */
function createAddressQuestions(
  /** The prefix of the address keys, which is also the prefix of the PDF names. */
  addressKey: string,
  /** When the address is asked at all. */
  isAsked: When,
  /** Whether it is the user's own address, so the browser may fill it in. */
  autofill = false,
): Field[] {
  const getAddressKey = (part: string) => `${addressKey}_${part}`;
  const addressFields = createAddressFields(addressKey, {
    county: getAddressKey('county'), city: getAddressKey('city'), sector: 'asked, but written together with the village', street: getAddressKey('street'),
    number: getAddressKey('number'), building: getAddressKey('building'), entrance: getAddressKey('entrance'), apartment: getAddressKey('apartment'),
  }, autofill).map((field): Field => {
    if (field.key === getAddressKey('city')) return { ...field, hint: 'Municipiul, orașul sau comuna', derive: { when: combineConditions(isAsked, isBucharestCounty(addressKey)), get: () => 'București' } };
    if (field.key === getAddressKey('sector')) return { ...field, pdf: undefined };
    if (field.key === getAddressKey('street')) return { ...field, req: false, hint: 'Lăsați gol dacă localitatea nu are străzi.' };
    return field;
  });
  const apartmentField = addressFields.pop()!;
  const streetIndex = addressFields.findIndex((field) => field.key === getAddressKey('street'));
  addressFields.splice(streetIndex, 0, { key: getAddressKey('village'), label: 'Satul', hint: 'Doar dacă locuiți într-o comună', show: (answers) => Boolean(answers[getAddressKey('city')]) && !isInBucharest(addressKey)(answers) });
  return [
    ...showOnlyWhen(isAsked, [...addressFields, { key: getAddressKey('floor'), label: 'Etaj', w: 2, pdf: getAddressKey('floor') }, apartmentField,
      { key: getAddressKey('postcode'), label: 'Cod poștal', w: 4, numeric: true, pdf: getAddressKey('postcode'), auto: autofill ? 'postal-code' : undefined }]),
    createWrittenField(getAddressKey('villageOrSector'), 'Satul/sectorul', getAddressKey('village_or_sector'), (answers) => {
      if (!isAsked(answers)) return undefined;
      if (isInBucharest(addressKey)(answers)) return answers[getAddressKey('sector')] && `Sector ${answers[getAddressKey('sector')]}`;
      return answers[getAddressKey('village')];
    }),
  ];
}

/**
 * A condition that holds when the county of the address is typed as Bucharest.
 */
function isBucharestCounty(
  /** The prefix of the address keys. */
  addressKey: string,
): When {
  return (answers) => /^bucure[sșş]ti$/i.test(String(answers[`${addressKey}_county`] ?? '').trim());
}

/**
 * The series and number of a person's identity card.
 */
function createIdCardFields(
  /** Whose card it is: "owner" or "proxy". */
  person: string,
): Field[] {
  return [
    { key: `${person}_idSeries`, label: 'Seria buletinului', w: 3, req: true, pdf: `${person}_id_series`, hint: 'Ex.: KZ' },
    { key: `${person}_idNumber`, label: 'Numărul buletinului', w: 3, req: true, pdf: `${person}_id_number`, hint: 'Ex.: 123456' },
  ];
}

// Constanța: taking a vehicle off the local tax records, for natural persons who sold, scrapped or otherwise lost it.
// Source: https://www.spit-ct.ro/documente-declarare-persoane-fizice/
// (Declaratie-pentru-scoaterea-din-evidenta-a-mijloacelor-de-transport-PF-Formular-tipizat.pdf), which also lists the papers to bring.
// The first block of the paper is the owner. The second one ("reprezentată prin") is only filled in for a proxy.
// The paper has printed words to choose from instead of tick boxes: the chosen one is underlined.

import { getFlag, getLabelledAnswer, getText } from '@formulare/engine/answers';
import { createAddressFields, isAlwaysTrue, combineConditions, isInBucharest, showOnlyWhen, createOption, createWrittenField } from '@formulare/engine/kit';
import type { Data, Field, Form, When } from '@formulare/engine/types';
import { requireValue } from '@formulare/engine/required';

const isRepresented: When = (d) => getFlag(d, 'represented');
const isSold: When = (d) => d.reason === 'sold';
const isTrailer: When = (d) => d.kind === 'trailer';
const hasEngine: When = (d) => d.kind === 'motor';

/** Underlines a printed word. `width` is that of the word, in points; "_" is about 5.8 wide and shrinks to fit. */
const createUnderscoreField = (word: string, width: number, when: When): Field =>
  createWrittenField(`underline_${word}`, `underline_${word}`, (d) => (when(d) ? '_'.repeat(Math.ceil(width / 5.8)) : null), { label: 'Varianta subliniată' });

/** An address with floor, village and postcode, in one screen. In Bucharest the city is not asked again. */
const createAddressQuestions = (who: string, applies: When, autofill = false): Field[] => {
  const getPlaceKey = (part: string) => `${who}_${part}`;
  const fields = createAddressFields(who, {
    county: getPlaceKey('county'), city: getPlaceKey('city'), sector: 'asked, but written together with the village', street: getPlaceKey('street'),
    number: getPlaceKey('number'), building: getPlaceKey('building'), entrance: getPlaceKey('entrance'), apartment: getPlaceKey('apartment'),
  }, autofill).map((f): Field => {
    if (f.key === getPlaceKey('city')) return { ...f, hint: 'Municipiul, orașul sau comuna', derive: { when: combineConditions(applies, isBucharestCounty(who)), get: () => 'București' } };
    if (f.key === getPlaceKey('sector')) return { ...f, pdf: undefined };
    if (f.key === getPlaceKey('street')) return { ...f, req: false, hint: 'Lăsați gol dacă localitatea nu are străzi.' };
    return f;
  });
  const apartment = requireValue(fields.pop(), 'the apartment, last of the address fields');
  const street = fields.findIndex((f) => f.key === getPlaceKey('street'));
  fields.splice(street, 0, { key: getPlaceKey('village'), label: 'Satul', hint: 'Doar dacă locuiți într-o comună', show: (d) => Boolean(d[getPlaceKey('city')]) && !isInBucharest(who)(d) });
  return [
    ...showOnlyWhen(applies, [...fields, { key: getPlaceKey('floor'), label: 'Etaj', w: 2, pdf: getPlaceKey('floor') }, apartment,
      { key: getPlaceKey('postcode'), label: 'Cod poștal', w: 4, numeric: true, pdf: getPlaceKey('postcode'), auto: autofill ? 'postal-code' : undefined }]),
    createWrittenField(getPlaceKey('villageOrSector'), getPlaceKey('village_or_sector'), (d) => {
      if (!applies(d)) return null;
      return isInBucharest(who)(d) ? getLabelledAnswer(d, getPlaceKey('sector'), 'Sector') : getText(d, getPlaceKey('village'));
    }, { label: 'Satul/sectorul' }),
  ];
};
const isBucharestCounty = (who: string): When => (d) => /^bucure[sșş]ti$/i.test(String(d[`${who}_county`] ?? '').trim());

const createIdCardFields = (who: string): Field[] => [
  { key: `${who}_idSeries`, label: 'Seria buletinului', w: 3, req: true, pdf: `${who}_id_series`, hint: 'Ex.: KZ' },
  { key: `${who}_idNumber`, label: 'Numărul buletinului', w: 3, req: true, pdf: `${who}_id_number`, hint: 'Ex.: 123456' },
];

/** SPIT's list of papers that prove what happened. */
const PROOF: Record<string, string> = {
  sold: 'Actul de înstrăinare (de exemplu contractul de vânzare-cumpărare), în original și 4 copii',
  scrapped: 'Dovada dezmembrării, casării sau predării la o unitate specializată (certificatul de distrugere), sau dovada retragerii definitive din circulație, în original și copie',
  stolen: 'Dovada furtului, în original și copie',
  exported: 'Dovada scoaterii definitive din România, în original și copie',
};

const form: Form = {
  prepare: ['Buletinul', 'Cartea de identitate și talonul mașinii', 'Actul care dovedește ce s-a întâmplat, de exemplu contractul de vânzare', 'Dacă ați vândut-o: numele și adresa cumpărătorului'],
  fileName: (d) => `scoatere-din-evidenta-auto-${d.owner_name || 'declaratie'}`,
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
          createUnderscoreField('sold', 35.7, isSold),
          createUnderscoreField('scrapped', 74, (d) => d.reason === 'scrapped'),
          createUnderscoreField('stolen', 24.2, (d) => d.reason === 'stolen'),
          createUnderscoreField('exported', 89.6, (d) => d.reason === 'exported'),
          createUnderscoreField('leasing_ended', 176.4, (d) => d.reason === 'leasingEnded'),
          createUnderscoreField('moved', 74.1, (d) => d.reason === 'moved'),
          { key: 'since', label: 'Când s-a întâmplat?', type: 'date', long: true, w: 3, req: true, pdf: 'since',
            fills: (v, d): Record<string, string> => (isSold(d) ? { documentDate: v } : {}) },
        ] },
      ],
    },
    {
      group: 'Ce s-a întâmplat', title: 'Cu ce act dovediți?',
      sections: [{ fields: [
        { key: 'proof', type: 'note', label: '', show: (d) => getProof(d) != null, text: (d) => {
          const requiredProof = getProof(d) ?? '';
          return `SPIT cere: ${requiredProof.charAt(0).toLowerCase()}${requiredProof.slice(1)}.`;
        } },
        { key: 'documentNumber', label: 'Numărul actului', w: 3, pdf: 'document_number', hint: 'Lăsați gol dacă nu are număr.' },
        { key: 'documentDate', label: 'Data actului', type: 'date', long: true, w: 3, req: true, pdf: 'document_date' },
        { key: 'deregistered', type: 'check', label: 'Am și certificat de radiere' },
        ...showOnlyWhen((d) => Boolean(d.deregistered), [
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
          .flatMap((f): Field[] => {
            if (f.pdf === 'x') return [{ ...f, pdf: undefined }];
            if (f.key === 'buyer_city') return [{ ...f, derive: { when: combineConditions(isSold, isBucharestCounty('buyer')), get: () => 'București' } }];
            if (f.key === 'buyer_street') return [{ ...f, req: false, hint: 'Lăsați gol dacă localitatea nu are străzi.' }];
            if (f.key === 'buyer_apartment') return [{ key: 'buyer_floor', label: 'Etaj', w: 2, pdf: 'buyer_floor' }, f];
            return [f];
          }),
      ]).concat(createWrittenField('buyerCountyOrSector', 'buyer_county_or_sector', (d) => {
        if (!isSold(d)) return null;
        const buyerSector = getText(d, 'buyer_sector');
        return isInBucharest('buyer')(d) && buyerSector ? `Sector ${buyerSector}` : getText(d, 'buyer_county');
      }, { label: 'Județul/sectorul' })) }],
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
          { key: 'capacity', type: 'choice', label: 'Ce sunteți pentru acest vehicul?', req: true, show: (d) => !isRepresented(d), options: [createOption('owner', 'Proprietar'), createOption('coowner', 'Coproprietar'), createOption('heir', 'Moștenitor')] },
          createUnderscoreField('owner', 33.2, (d) => !isRepresented(d) && d.capacity === 'owner'),
          createUnderscoreField('coowner', 40.7, (d) => !isRepresented(d) && d.capacity === 'coowner'),
          createUnderscoreField('heir', 36.6, (d) => !isRepresented(d) && d.capacity === 'heir'),
          createUnderscoreField('proxy', 40, isRepresented),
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
  after: (d) => [
    'Tipăriți declarația și semnați-o. Variantele alese de dvs. sunt subliniate în text.',
    'Pe fiecare copie atașată scrieți „Conform cu originalul” și semnați.',
    'Depuneți-o la Serviciul Public de Impozite și Taxe (SPIT) Constanța, împreună cu documentele de mai jos. „Nr.” din colțul de sus rămâne gol.',
    ...(d.reason === 'scrapped' ? ['Nu mai aveți dovada dezmembrării? SPIT cere atunci o declarație pe propria răspundere despre cum s-a pierdut documentul. În acest caz mașina se scoate din evidență de la 1 ianuarie al anului următor și numai dacă impozitul pe ea este plătit integral.'] : []),
  ],
  attachments: (d) => [
    getProof(d) ?? 'Actul trecut în declarație',
    ...(isSold(d) ? [
      'Certificatul de atestare fiscală eliberat pentru vânzare, în copie. Nu este necesar dacă ați folosit contractul tipizat ITL-054',
      'Certificatul de atestare fiscală al cumpărătorului, de la primăria localității în care are domiciliul',
    ] : []),
    ...(d.deregistered ? ['Certificatul de radiere'] : []),
    ...(!isRepresented(d) && d.capacity === 'heir' ? ['Certificatul de moștenitor'] : []),
    'Cărțile de identitate ale proprietarilor',
    'Certificatul de căsătorie, dacă este cazul',
    'Cartea de identitate și certificatul de înmatriculare (talonul) ale vehiculului',
    ...(isRepresented(d) ? ['Împuternicirea și cartea de identitate a împuternicitului'] : []),
  ],
};

export default form;

/** The document SPIT asks for as proof of the chosen reason, or null while no reason with one is chosen. */
function getProof(
  /** The answers given so far. */
  d: Data,
): string | null {
  return PROOF[getText(d, 'reason') ?? ''] ?? null;
}

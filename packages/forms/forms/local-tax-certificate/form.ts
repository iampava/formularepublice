// Request for a certificate about local taxes (home, land, vehicles), for natural persons. National model 2016 ITL-010.
// template.pdf was converted with LibreOffice from the official "ITL010 CERERE CERTIFICAT.doc" published on https://www.primaria-iasi.ro
// (page "Direcția Generală Economică și Finanțe Publice Locale"). `pdf` names refer to layout.json.

import { isAlwaysTrue, combineConditions, hasChosen, isInBucharest, showOnlyWhen, createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, When } from '@formulare/engine/types';

const isAboutAssets: When = (answers) => isPurpose('transfer')(answers) || isPurpose('asset')(answers);
const isOwner: When = (answers) => answers.quality === 'owner';
const isActingForOthers: When = (answers) => ['proxy', 'executor'].includes(answers.quality);

const PROPERTIES = ['property1', 'property2', 'property3'];

/**
 * Splits a text over printed lines of different lengths. Lines only get fuller, so smaller, if they have to.
 */
export function fillLines(
  /** The text to split, at spaces. */
  text: string,
  /** How many characters fit on each printed line. */
  lengths: number[],
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  for (let scale = 1; ; scale += 0.05) {
    const lines = lengths.map(() => '');
    let lineIndex = 0;
    for (const word of words) {
      while (lineIndex < lines.length && `${lines[lineIndex]} ${word}`.trim().length > lengths[lineIndex] * scale) lineIndex++;
      if (lineIndex === lines.length) break;
      lines[lineIndex] = `${lines[lineIndex]} ${word}`.trim();
    }
    if (lineIndex < lines.length) return lines;
  }
}

const form: Form = {
  prepare: ['Buletinul sau pașaportul', 'Adresa imobilului sau adresa la care este înregistrată mașina', 'Numărul de rol de la taxe locale, dacă îl știți'],
  fileName: (answers) => `certificat-fiscal-local-${answers.name || 'cerere'}`,
  defaults: () => {
    const now = new Date();
    return { idType: 'CI', signingDate: new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10) };
  },
  unused: ['office_number', 'office_date', 'signature'], // filled in by the institution; signed by hand
  steps: [
    {
      group: 'Datele dvs.', title: 'Cine sunteți?', intro: 'Datele persoanei care semnează cererea, chiar dacă o depune în numele altcuiva.',
      sections: [{ fields: [
        { key: 'name', label: 'Numele și prenumele', req: true, pdf: 'name', auto: 'name', hint: 'Ca în buletin' },
        { key: 'cnp', label: 'CNP', req: true, check: 'cnp', numeric: true, pdf: 'cnp' },
        { key: 'idType', label: 'Actul de identitate', type: 'select', req: true, options: [
          createOption('CI', 'Carte de identitate'), createOption('BI', 'Buletin de identitate (model vechi)'), createOption('passport', 'Pașaport'), createOption('AI', 'Alt act de identitate')] },
        { key: 'idSeries', label: 'Seria', w: 2, pdf: 'id_series', hint: 'Dacă are' },
        { key: 'idNumber', label: 'Numărul', w: 4, req: true, pdf: 'id_number' },
        ...createUnderlinedFields('idType', [['BI', 'id_bi', 2], ['CI', 'id_ci', 2], ['AI', 'id_ai', 2], ['passport', 'id_passport', 4]]),
        { key: 'email', label: 'E-mail', check: 'email', auto: 'email', pdf: 'email' },
      ] }],
    },
    {
      group: 'Datele dvs.', title: 'Unde locuiți?', intro: 'Adresa de domiciliu a dvs., cel care semnează.',
      sections: [{ fields: [
        { key: 'home_city', label: 'Localitatea', req: true, hint: 'La comune și sate, scrieți și județul.' },
        { key: 'home_sector', label: 'Sectorul', req: true, check: 'sector', numeric: true, show: isInBucharest('home') },
        createWrittenField('cityLine', 'city', getCityLine),
        { key: 'home_street', label: 'Strada', w: 4, pdf: 'street', auto: 'address-line1', hint: 'Lăsați gol dacă localitatea nu are străzi.' },
        { key: 'home_number', label: 'Nr.', w: 2, pdf: 'number' },
        { key: 'home_building', label: 'Bloc', w: 3, pdf: 'building' },
        { key: 'home_entrance', label: 'Scara', w: 3, pdf: 'entrance' },
        { key: 'home_floor', label: 'Etaj', w: 3, pdf: 'floor' },
        { key: 'home_apartment', label: 'Apart.', w: 3, pdf: 'apartment' },
      ] }],
    },
    {
      group: 'Certificatul', title: 'La ce vă trebuie certificatul?',
      sections: [
        { fields: [
          { key: 'purpose', type: 'choice', req: true, label: 'Îmi trebuie pentru', options: [
            createOption('transfer', 'Vânzarea sau altă înstrăinare', undefined, 'A unei case, a unui teren sau a unei mașini'),
            createOption('asset', 'Altceva, legat de o casă, un teren sau o mașină'),
            createOption('other', 'Altceva, fără legătură cu un anumit bun')] },
          { key: 'assetPurpose', label: 'Pentru ce anume?', req: true, show: isPurpose('asset'), pdf: 'asset_purpose', hint: 'În 1–2 cuvinte: locul de pe formular este mic.' },
          { key: 'otherPurpose', label: 'Pentru ce anume?', req: true, show: isPurpose('other') },
          ...createWrittenLines('other_purpose', isPurpose('other'), (answers) => answers.otherPurpose ?? '', [62, 57, 62]),
        ] },
        { fields: [{ key: 'taxRole', label: 'Numărul de rol', pdf: 'tax_role_number', hint: 'Pe formular: „rolul nominal unic” de la taxe locale. Puteți lăsa gol.' }] },
      ],
    },
    {
      group: 'Certificatul', title: 'Despre ce bunuri este vorba?', show: isAboutAssets,
      sections: [
        { fields: showOnlyWhen(isAboutAssets, [
          { key: 'assets', type: 'multi', label: 'Bifați ce se potrivește', req: true, options: [
            createOption('realEstate', 'Casă, apartament sau teren'), createOption('vehicles', 'Mașină sau alt mijloc de transport')] }]) },
        { title: 'Casa, apartamentul sau terenul', fields: showOnlyWhen(hasAsset('realEstate'), [
          { key: 'propertyIsHome', type: 'quick', label: 'Este la adresa mea de domiciliu', show: isFilled('home_street'), set: (answers) => ({ property1: getHomeAddress(answers) }) },
          { key: 'property1', label: 'Adresa', req: true, hint: 'Strada, numărul, blocul, apartamentul și localitatea' },
          { key: 'property2', label: 'Adresa altui imobil', show: isFilled('property1') },
          { key: 'property3', label: 'Adresa altui imobil', show: combineConditions(isFilled('property1'), isFilled('property2')) },
        ]) },
        { title: 'Mașina', fields: showOnlyWhen(hasAsset('vehicles'), [
          { key: 'vehicleIsHome', type: 'quick', label: 'Este înregistrată la adresa mea de domiciliu', show: isFilled('home_street'), set: (answers) => ({ vehicleAddress: getHomeAddress(answers) }) },
          { key: 'vehicleAddress', label: 'Adresa la care este înregistrată', req: true, hint: 'Strada, numărul, blocul, apartamentul și localitatea' },
        ]) },
        { fields: [
          createTickField('transferRealEstate', 'transfer', 'realEstate', 'transfer_real_estate'),
          ...createWrittenLines('transfer_real_estate', combineConditions(isPurpose('transfer'), hasAsset('realEstate')), getPropertyText, [43, 76, 57]),
          createTickField('transferVehicles', 'transfer', 'vehicles', 'transfer_vehicles'),
          ...createWrittenLines('transfer_vehicles', combineConditions(isPurpose('transfer'), hasAsset('vehicles')), getVehicleText, [28, 74, 57]),
          createTickField('assetRealEstate', 'asset', 'realEstate', 'asset_real_estate'),
          ...createWrittenLines('asset_real_estate', combineConditions(isPurpose('asset'), hasAsset('realEstate')), getPropertyText, [43, 76, 57]),
          createTickField('assetVehicles', 'asset', 'vehicles', 'asset_vehicles'),
          ...createWrittenLines('asset_vehicles', combineConditions(isPurpose('asset'), hasAsset('vehicles')), getVehicleText, [28, 69]),
        ] },
      ],
    },
    {
      group: 'Certificatul', title: 'În ce calitate cereți certificatul?',
      sections: [{ fields: [
        { key: 'quality', type: 'choice', req: true, label: 'Sunt', options: [
          createOption('owner', 'Proprietar'),
          createOption('coOwner', 'Coproprietar', undefined, 'Bunul este al meu și al altcuiva'),
          createOption('heir', 'Moștenitor'),
          createOption('proxy', 'Mandatat', undefined, 'Cer certificatul în numele altcuiva'),
          createOption('executor', 'Executor', undefined, 'Fiscal, judecătoresc sau bancar')] },
        ...createUnderlinedFields('quality', [['owner', 'quality_owner', 5], ['coOwner', 'quality_co_owner', 6], ['proxy', 'quality_proxy', 4], ['executor', 'quality_executor', 4], ['heir', 'quality_heir', 5]]),
        { key: 'ownershipDocument', label: 'Actul de proprietate sau de moștenire', show: (answers) => isFilled('quality')(answers) && !isActingForOthers(answers), hint: 'Pe scurt, felul actului și numărul. Ex.: contract 123/2015' },
        { key: 'mandateDocument', label: 'Actul care vă dă acest drept', req: true, show: isActingForOthers, hint: 'Pe scurt, felul actului și numărul. Ex.: procură 123/2026' },
        createWrittenField('proofDocument', 'proof_document', (answers) => (isActingForOthers(answers) ? answers.mandateDocument : isFilled('quality')(answers) ? answers.ownershipDocument : undefined)),
        { key: 'share', type: 'choice', label: 'Dacă bunul are mai mulți proprietari, ce să scrie pe certificat?', req: true, show: (answers) => isFilled('quality')(answers) && !isOwner(answers), options: [
          createOption('own', 'Doar cota mea de proprietate', 'share_only', 'Sau a persoanei pe care o reprezentați'),
          createOption('all', 'Tot bunul', 'share_all', 'Toți coproprietarii și toate sumele de plată pentru bun'),
          { ...createOption('single', 'Nu are mai mulți proprietari'), show: (answers) => answers.quality !== 'coOwner' }] },
      ] }],
    },
    {
      group: 'Gata', title: 'Descărcați cererea', final: true,
      sections: [{ title: 'Ultimul detaliu', fields: [{ key: 'signingDate', label: 'Data semnării', type: 'date', long: true, req: true, pdf: 'signing_date' }] }],
    },
  ],
  after: (answers) => [
    'Tipăriți cererea și semnați-o pe prima pagină. A doua pagină conține doar notele formularului.',
    'Depuneți-o la biroul de taxe și impozite locale al primăriei.',
    ...(answers.quality === 'proxy' ? ['Formularul nu are rând pentru numele persoanei pe care o reprezentați. Spuneți-l când depuneți cererea.'] : []),
  ],
  attachments: (answers) => (answers.quality === 'heir' ? ['Copia actului de deces al titularului'] : []),
};

export default form;

/**
 * Creates the condition that the certificate is asked for a given purpose.
 */
function isPurpose(
  /** The purpose, such as `transfer`. */
  purpose: string,
): When {
  return (answers) => answers.purpose === purpose;
}

/**
 * Creates the condition that the certificate is about assets and one of them is of the given kind.
 */
function hasAsset(
  /** The kind of asset, such as `realEstate`. */
  asset: string,
): When {
  return (answers) => isAboutAssets(answers) && hasChosen(answers, 'assets', asset);
}

/**
 * Creates the condition that a question has an answer that is not only spaces.
 */
function isFilled(
  /** The key of the question. */
  key: string,
): When {
  return (answers) => Boolean(answers[key]?.trim());
}

/**
 * Creates a field that is written on the PDF but never asked.
 */
function createWrittenField(
  /** The key of the field. */
  key: string,
  /** The name of the PDF box the text goes into. */
  pdf: string,
  /** Works out the text from the answers; undefined leaves the box empty. */
  get: (answers: Data) => string | undefined,
): Field {
  return { key, label: key, pdf, derive: { when: isAlwaysTrue, get } };
}

/**
 * Creates the fields that underline the word that applies, out of words the paper lists in a sentence. The line is a row of long dashes: thicker than underscores, so it survives printing.
 */
function createUnderlinedFields(
  /** The key of the question whose answer picks the word. */
  question: string,
  /** For each word: the answer that picks it, its PDF box and how many dashes cover it. */
  words: [value: string, pdf: string, length: number][],
): Field[] {
  return words.map(([value, pdf, length]) => createWrittenField(`${pdf}_line`, pdf, (answers) => (answers[question] === value ? '—'.repeat(length) : undefined)));
}

/**
 * Creates the fields that write a text over several printed lines.
 */
function createWrittenLines(
  /** The prefix of the PDF boxes, one per line. */
  pdf: string,
  /** When the text is written. */
  when: When,
  /** Works out the text from the answers. */
  get: (answers: Data) => string,
  /** How many characters fit on each printed line. */
  lengths: number[],
): Field[] {
  return lengths.map((_, lineIndex) => createWrittenField(`${pdf}_text${lineIndex + 1}`, `${pdf}_line${lineIndex + 1}`, (answers) => (when(answers) ? fillLines(get(answers), lengths)[lineIndex] : undefined)));
}

/**
 * Joins the parts that are filled in, trimmed, and skips the empty ones.
 */
function joinParts(
  /** The parts, where empty, undefined or false ones are left out. */
  parts: (string | undefined | false)[],
  /** What goes between two parts. */
  separator: string,
) {
  return parts.filter((part) => typeof part === 'string').map((part) => part.trim()).filter(Boolean).join(separator);
}

/**
 * Gets the user's town, with the sector in Bucharest.
 */
function getCityLine(
  /** The user's answers. */
  answers: Data,
) {
  return joinParts([answers.home_city, isInBucharest('home')(answers) && answers.home_sector && `sector ${answers.home_sector}`], ', ');
}

/**
 * Gets the user's full home address on one line.
 */
function getHomeAddress(
  /** The user's answers. */
  answers: Data,
) {
  return joinParts([
    joinParts([answers.home_street, answers.home_number && `nr. ${answers.home_number}`], ' '), answers.home_building && `bl. ${answers.home_building}`,
    answers.home_entrance && `sc. ${answers.home_entrance}`, answers.home_floor && `et. ${answers.home_floor}`, answers.home_apartment && `ap. ${answers.home_apartment}`, getCityLine(answers),
  ], ', ');
}

/**
 * Gets the addresses of the properties, up to the first one left empty.
 */
function getProperties(
  /** The user's answers. */
  answers: Data,
) {
  return PROPERTIES.filter((_, propertyIndex) => PROPERTIES.slice(0, propertyIndex).every((earlierProperty) => isFilled(earlierProperty)(answers))).map((key) => answers[key]);
}

/**
 * Gets the addresses of the properties as one text.
 */
function getPropertyText(
  /** The user's answers. */
  answers: Data,
) {
  return joinParts(getProperties(answers), '; ');
}

/**
 * Gets the address where the vehicle is registered.
 */
function getVehicleText(
  /** The user's answers. */
  answers: Data,
) {
  return answers.vehicleAddress ?? '';
}

/**
 * Creates a box that is ticked when the purpose and the kind of asset both match.
 */
function createTickField(
  /** The key of the field. */
  key: string,
  /** The purpose that ticks it. */
  purpose: string,
  /** The kind of asset that ticks it. */
  asset: string,
  /** The name of the PDF box. */
  pdf: string,
): Field {
  return {
    key, label: key, type: 'choice', options: [createOption('yes', 'Da', pdf)],
    derive: { when: isAlwaysTrue, get: (answers) => (answers.purpose === purpose && hasChosen(answers, 'assets', asset) ? 'yes' : undefined) },
  };
}

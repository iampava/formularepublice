// Request for a certificate about local taxes (home, land, vehicles), for natural persons. National model 2016 ITL-010.
// template.pdf was converted with LibreOffice from the official "ITL010 CERERE CERTIFICAT.doc" published on https://www.primaria-iasi.ro
// (page "Direcția Generală Economică și Finanțe Publice Locale"). `pdf` names refer to layout.json.

import { isAlwaysTrue, combineConditions, hasChosen, isInBucharest, showOnlyWhen, createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, When } from '@formulare/engine/types';

const isPurpose = (purpose: string): When => (d) => d.purpose === purpose;
const isAboutAssets: When = (d) => isPurpose('transfer')(d) || isPurpose('asset')(d);
const hasAsset = (asset: string): When => (d) => isAboutAssets(d) && hasChosen(d, 'assets', asset);
const isOwner: When = (d) => d.quality === 'owner';
const actsForOthers: When = (d) => ['proxy', 'executor'].includes(d.quality);
const isFilled = (key: string): When => (d) => Boolean(d[key]?.trim());

/** Written on the PDF but never asked. */
const createWrittenField = (key: string, pdf: string, get: (d: Data) => string | undefined): Field => ({ key, label: key, pdf, derive: { when: isAlwaysTrue, get } });

/** The paper lists these words in a sentence. The one that applies gets underlined, with a row of long dashes: thicker than underscores, so it survives printing. */
const createUnderlinedFields = (question: string, words: [value: string, pdf: string, length: number][]): Field[] =>
  words.map(([value, pdf, length]) => createWrittenField(`${pdf}_line`, pdf, (d) => (d[question] === value ? '—'.repeat(length) : undefined)));

/** Splits a text over printed lines of different lengths (in characters). Lines only get fuller, so smaller, if they have to. */
export function fillLines(text: string, lengths: number[]): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  for (let scale = 1; ; scale += 0.05) {
    const lines = lengths.map(() => '');
    let line = 0;
    for (const word of words) {
      while (line < lines.length && `${lines[line]} ${word}`.trim().length > lengths[line] * scale) line++;
      if (line === lines.length) break;
      lines[line] = `${lines[line]} ${word}`.trim();
    }
    if (line < lines.length) return lines;
  }
}
const createWrittenLines = (pdf: string, when: When, get: (d: Data) => string, lengths: number[]): Field[] =>
  lengths.map((_, i) => createWrittenField(`${pdf}_text${i + 1}`, `${pdf}_line${i + 1}`, (d) => (when(d) ? fillLines(get(d), lengths)[i] : undefined)));

const joinParts = (parts: (string | undefined | false)[], separator: string) => parts.filter((part) => typeof part === 'string').map((part) => part.trim()).filter(Boolean).join(separator);
const getCityLine = (d: Data) => joinParts([d.home_city, isInBucharest('home')(d) && d.home_sector && `sector ${d.home_sector}`], ', ');
const getHomeAddress = (d: Data) => joinParts([
  joinParts([d.home_street, d.home_number && `nr. ${d.home_number}`], ' '), d.home_building && `bl. ${d.home_building}`,
  d.home_entrance && `sc. ${d.home_entrance}`, d.home_floor && `et. ${d.home_floor}`, d.home_apartment && `ap. ${d.home_apartment}`, getCityLine(d),
], ', ');

const PROPERTIES = ['property1', 'property2', 'property3'];
const getProperties = (d: Data) => PROPERTIES.filter((_, i) => PROPERTIES.slice(0, i).every((k) => isFilled(k)(d))).map((key) => d[key]);
const getPropertyText = (d: Data) => joinParts(getProperties(d), '; ');
const getVehicleText = (d: Data) => d.vehicleAddress ?? '';

const createTickField = (key: string, purpose: string, asset: string, pdf: string): Field => ({
  key, label: key, type: 'choice', options: [createOption('yes', 'Da', pdf)],
  derive: { when: isAlwaysTrue, get: (d) => (d.purpose === purpose && hasChosen(d, 'assets', asset) ? 'yes' : undefined) },
});

const form: Form = {
  prepare: ['Buletinul sau pașaportul', 'Adresa imobilului sau adresa la care este înregistrată mașina', 'Numărul de rol de la taxe locale, dacă îl știți'],
  fileName: (d) => `certificat-fiscal-local-${d.name || 'cerere'}`,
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
          ...createWrittenLines('other_purpose', isPurpose('other'), (d) => d.otherPurpose ?? '', [62, 57, 62]),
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
          { key: 'propertyIsHome', type: 'quick', label: 'Este la adresa mea de domiciliu', show: isFilled('home_street'), set: (d) => ({ property1: getHomeAddress(d) }) },
          { key: 'property1', label: 'Adresa', req: true, hint: 'Strada, numărul, blocul, apartamentul și localitatea' },
          { key: 'property2', label: 'Adresa altui imobil', show: isFilled('property1') },
          { key: 'property3', label: 'Adresa altui imobil', show: combineConditions(isFilled('property1'), isFilled('property2')) },
        ]) },
        { title: 'Mașina', fields: showOnlyWhen(hasAsset('vehicles'), [
          { key: 'vehicleIsHome', type: 'quick', label: 'Este înregistrată la adresa mea de domiciliu', show: isFilled('home_street'), set: (d) => ({ vehicleAddress: getHomeAddress(d) }) },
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
        { key: 'ownershipDocument', label: 'Actul de proprietate sau de moștenire', show: (d) => isFilled('quality')(d) && !actsForOthers(d), hint: 'Pe scurt, felul actului și numărul. Ex.: contract 123/2015' },
        { key: 'mandateDocument', label: 'Actul care vă dă acest drept', req: true, show: actsForOthers, hint: 'Pe scurt, felul actului și numărul. Ex.: procură 123/2026' },
        createWrittenField('proofDocument', 'proof_document', (d) => (actsForOthers(d) ? d.mandateDocument : isFilled('quality')(d) ? d.ownershipDocument : undefined)),
        { key: 'share', type: 'choice', label: 'Dacă bunul are mai mulți proprietari, ce să scrie pe certificat?', req: true, show: (d) => isFilled('quality')(d) && !isOwner(d), options: [
          createOption('own', 'Doar cota mea de proprietate', 'share_only', 'Sau a persoanei pe care o reprezentați'),
          createOption('all', 'Tot bunul', 'share_all', 'Toți coproprietarii și toate sumele de plată pentru bun'),
          { ...createOption('single', 'Nu are mai mulți proprietari'), show: (d) => d.quality !== 'coOwner' }] },
      ] }],
    },
    {
      group: 'Gata', title: 'Descărcați cererea', final: true,
      sections: [{ title: 'Ultimul detaliu', fields: [{ key: 'signingDate', label: 'Data semnării', type: 'date', long: true, req: true, pdf: 'signing_date' }] }],
    },
  ],
  after: (d) => [
    'Tipăriți cererea și semnați-o pe prima pagină. A doua pagină conține doar notele formularului.',
    'Depuneți-o la biroul de taxe și impozite locale al primăriei.',
    ...(d.quality === 'proxy' ? ['Formularul nu are rând pentru numele persoanei pe care o reprezentați. Spuneți-l când depuneți cererea.'] : []),
  ],
  attachments: (d) => (d.quality === 'heir' ? ['Copia actului de deces al titularului'] : []),
};

export default form;

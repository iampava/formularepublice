// Cluj-Napoca: declaring a home for the building tax, for natural persons. The questions are shared with the other cities.
// Source: https://files.primariaclujnapoca.ro/2023/07/26/2016-ITL-001-Declaratie_cladiri_PF.pdf
// Papers to bring: https://primariaclujnapoca.ro/taxe-si-impozite-locale/persoane-fizice/, "Luarea în evidență a clădirilor".
// The template's own page break cuts the signature row in two, between pages 2 and 3.

import { createBuildingTaxForm, isBuilt, isExempt, isHouse, isRepresented, isLivingAbroad, negateCondition } from '../bucharest-s5-building-tax/definition';

export default createBuildingTaxForm({
  name: 'Primăria Cluj-Napoca',
  area: 'municipiul Cluj-Napoca',
  city: 'Cluj-Napoca',
  county: 'Cluj',
  hasResidentialBox: true,
  hasEmailReply: true,
  signAt: 'la sfârșitul paginii 2',
  paperLines: 9,
  papers: [
    { value: 'deed', label: 'Actul prin care ați obținut locuința', onPaper: 'Actul de dobândire', show: negateCondition(isBuilt) },
    { value: 'reception', label: 'Autorizația de construire și procesul-verbal de recepție', onPaper: 'Autorizația de construire și PV de recepție', show: isBuilt },
    { value: 'plan', label: 'Schița casei', onPaper: 'Schița construcției', hint: 'Cu toate nivelurile și dimensiunile exterioare. Pentru o casă nouă: memoriul tehnic', show: isHouse },
    { value: 'energy', label: 'Certificatul de performanță energetică', onPaper: 'Certificatul energetic', hint: 'Dacă ați cumpărat locuința sau ați construit-o', show: (answers) => answers.origin !== 'received' },
    { value: 'ids', label: 'Buletinele celorlalți proprietari', onPaper: 'Actele de identitate ale coproprietarilor', show: (answers) => Number(answers.coowners) > 0 },
    { value: 'mandate', label: 'Împuternicirea, în original, și buletinul împuternicitului', onPaper: 'Împuternicirea și actul de identitate', show: isRepresented },
    { value: 'annex', label: 'Formularul „Anexă la ITL-001 – model 2016”', onPaper: 'Anexa la ITL-001', hint: 'Cerut dacă aveți rezidența în alt stat din Uniunea Europeană', show: isLivingAbroad },
    { value: 'exemption', label: 'Actele care dovedesc scutirea sau reducerea', onPaper: 'Acte pentru scutire/reducere', show: isExempt },
  ],
});

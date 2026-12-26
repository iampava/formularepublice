// Constanța: declaring a home for the building tax, for natural persons. The questions are shared with the other cities.
// Source: https://www.spit-ct.ro/documente-declarare-persoane-fizice/ (file published in March 2026), which also lists the papers to
// bring and has a filled-in example.

import { createBuildingTaxForm, isBuilt, isExempt, isRepresented, negateCondition } from '../bucharest-s5-building-tax/definition';

export default createBuildingTaxForm({
  name: 'Serviciul Public de Impozite și Taxe (SPIT) Constanța',
  area: 'municipiul Constanța',
  city: 'Constanța',
  county: 'Constanța',
  hasResidentialBox: false,
  signAt: 'la pagina 2',
  paperLines: 6,
  after: ['Termenul anunțat de SPIT este de 30 de zile de la data actului prin care ați obținut locuința. Pentru o construcție nouă, 30 de zile de la procesul-verbal de recepție finală.'],
  papers: [
    { value: 'deed', label: 'Actul prin care ați obținut locuința', onPaper: 'Actul de dobândire', show: negateCondition(isBuilt) },
    { value: 'energy', label: 'Certificatul de performanță energetică', onPaper: 'Certificatul energetic', show: negateCondition(isBuilt) },
    { value: 'reception', label: 'Autorizația de construire și procesul-verbal de recepție', onPaper: 'Autorizația de construire, PV recepție', show: isBuilt },
    { value: 'building', label: 'Certificatul de urbanism, memoriul justificativ și nota de regularizare a taxei', onPaper: 'Certif. urbanism, memoriu, notă regularizare', hint: 'Nota privind regularizarea taxei la autorizația de construire', show: isBuilt },
    { value: 'plan', label: 'Planurile sau schițele cadastrale', onPaper: 'Planurile/schițele cadastrale' },
    { value: 'ids', label: 'Buletinele proprietarilor', onPaper: 'Actele de identitate' },
    { value: 'mandate', label: 'Împuternicirea și buletinul împuternicitului', onPaper: 'Împuternicirea și actul de identitate', show: isRepresented },
    { value: 'exemption', label: 'Actele care dovedesc scutirea sau reducerea', onPaper: 'Acte pentru scutire/reducere', show: isExempt },
  ],
});

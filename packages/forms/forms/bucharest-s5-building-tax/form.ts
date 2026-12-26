// Bucharest, Sector 5: declaring a home for the building tax, for natural persons. The questions are in definition.ts.
// Source: https://ditl5.ro/persoane-fizice/formulare/ (PDF of 2017, still published in December 2026).
// Papers to bring: https://ditl5.ro/persoane-fizice/acte-necesare/, "Declararea unei clădiri rezidențiale".

import { createBuildingTaxForm, isBuilt, isExempt, isRepresented, negateCondition } from './definition';

export default createBuildingTaxForm({
  name: 'Direcția de Impozite și Taxe Locale (DITL) Sector 5',
  area: 'Sectorul 5 al Bucureștiului',
  city: 'București',
  county: 'Sector 5',
  hasResidentialBox: true,
  signAt: 'la pagina 2',
  paperLines: 9,
  papers: [
    { value: 'deed', label: 'Actul de proprietate', onPaper: 'Actul de proprietate', hint: 'Original și copie', show: negateCondition(isBuilt) },
    { value: 'reception', label: 'Autorizația de construire și procesul-verbal de recepție', onPaper: 'Autorizația de construire și PV de recepție', hint: 'Original și copie', show: isBuilt },
    { value: 'plan', label: 'Schița apartamentului sau a casei', onPaper: 'Schița clădirii', hint: 'Original și copie' },
    { value: 'energy', label: 'Certificatul energetic', onPaper: 'Certificatul energetic' },
    { value: 'ids', label: 'Buletinele proprietarilor', onPaper: 'Actele de identitate ale proprietarilor' },
    { value: 'mandate', label: 'Împuternicirea și buletinul împuternicitului', onPaper: 'Împuternicirea și actul de identitate', hint: 'Împuternicirea trebuie să spună și adresa locuinței, și că este pentru înscrierea ei', show: isRepresented },
    { value: 'exemption', label: 'Actele care dovedesc scutirea sau reducerea', onPaper: 'Acte pentru scutire/reducere', show: isExempt },
  ],
});

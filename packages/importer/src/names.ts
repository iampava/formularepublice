// English draft names from the Romanian labels these forms keep repeating.
const WORDS: [RegExp, string][] = [
  [/^(numele? (si|\/) prenume|numele, prenume|nume, prenume)/, 'fullName'],
  [/^nume(le)? titular/, 'accountHolder'],
  [/^(numar|nr\.?) cont|^cont bancar|iban/, 'iban'],
  [/^cont(ul)?\b/, 'account'],
  [/^nume/, 'lastName'],
  [/^prenume/, 'firstName'],
  [/cod numeric personal|^c\.?n\.?p/, 'cnp'],
  [/cod.* (inregistrare|identificare) fiscala/, 'taxId'],
  [/^act(ul)? (de )?identitate/, 'idType'],
  [/^seri[ae]/, 'idSeries'],
  [/^eliberat/, 'issuedBy'],
  [/^(la )?data/, 'date'],
  [/^str(ada|\.|$)|str\.$/, 'street'],
  [/^bl(oc|\.|$)/, 'building'],
  [/^sc(ara|\.|$)/, 'entrance'],
  [/^et(aj|\.|$)/, 'floor'],
  [/^ap(art|artament)?(\.|$)/, 'apartment'],
  [/^cod postal/, 'postalCode'],
  [/^(judet|judetul)\b/, 'county'],
  [/^sector/, 'sector'],
  [/^initiala/, 'initial'],
  [/^(localitate|mun\.|municipi|oras)/, 'city'],
  [/^(sat|comuna)\b/, 'village'],
  [/^tel/, 'phone'],
  [/^mobil/, 'mobile'],
  [/^fax/, 'fax'],
  [/^e-?mail/, 'email'],
  [/^(si anume )?\(?tara/, 'country'],
  [/^de la/, 'from'],
  [/^pana la/, 'until'],
  [/^(in|din) perioada/, 'period'],
  [/banca/, 'bank'],
  [/^altele/, 'other'],
  [/^semnatura/, 'signature'],
  [/^(numar|nr)\b/, 'number'],
  [/^nu\b/, 'no'],
  [/^da\b/, 'yes'],
  [/^romana/, 'romanian'],
  [/^anul\b/, 'year'],
  [/^suma/, 'amount'],
];

/**
 * Gives a draft English name for a Romanian label, or nothing when the label is not a known one.
 */
export function getEnglishName(
  /** The text printed next to a place, as found in the PDF. */
  label: string,
): string | undefined {
  const plainLabel = label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^[^a-z(]+/, '').trim();
  return WORDS.find(([pattern]) => pattern.test(plainLabel))?.[1];
}

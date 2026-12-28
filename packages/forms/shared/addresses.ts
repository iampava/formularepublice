// Addresses asked on one screen and written on one line, for forms whose PDF places are named `<who>_<part>`, like `owner_street`.
import { getLabelledAnswer, getText } from '@formulare/engine/answers';
import { createAddressFields, combineConditions, isFilled, isInBucharest, showOnlyWhen } from '@formulare/engine/kit';
import { joinParts } from '@formulare/engine/text';
import type { Data, Field, When } from '@formulare/engine/types';

/**
 * A full address on one screen. In Bucharest the city is not asked again; elsewhere a village can be added.
 * @param who whose address it is, the prefix of its keys and PDF places
 * @param applies when the address is asked
 * @param autofill whether it is the user's own address, which the browser may fill in
 */
export const createAddressQuestions = (who: string, applies: When, autofill = false): Field[] => {
  const getPlaceKey = (part: string) => `${who}_${part}`;
  const addressFields = createAddressFields(who, {
    county: getPlaceKey('county'), city: getPlaceKey('city'), sector: 'asked here, written elsewhere', street: getPlaceKey('street'),
    number: getPlaceKey('number'), building: getPlaceKey('building'), entrance: getPlaceKey('entrance'), apartment: getPlaceKey('apartment'),
  }, autofill).flatMap((field): Field[] => {
    if (field.key === getPlaceKey('city')) return [{ ...field, hint: 'Municipiul, orașul sau comuna', derive: { when: combineConditions(applies, isInCapital(who)), get: () => 'București' } }];
    if (field.key === getPlaceKey('sector')) {
      return [{ ...field, pdf: undefined }, { key: getPlaceKey('village'), label: 'Satul', w: 3, hint: 'Doar dacă locuiți într-o comună', show: (data) => isFilled(getPlaceKey('city'))(data) && !isInBucharest(who)(data) }];
    }
    if (field.key === getPlaceKey('street')) return [{ ...field, req: false, hint: 'Lăsați gol dacă localitatea nu are străzi.' }];
    if (field.key === getPlaceKey('apartment')) return [{ key: getPlaceKey('floor'), label: 'Etaj', w: 2, pdf: getPlaceKey('floor') }, field];
    return [field];
  });
  return showOnlyWhen(applies, [...addressFields, { key: getPlaceKey('postcode'), label: 'Cod poștal', w: 4, numeric: true, pdf: getPlaceKey('postcode'), auto: autofill ? 'postal-code' : undefined }]);
};

/**
 * "Sector 6" or the village, for blanks that mean either.
 * @param who whose address it is, the prefix of its keys
 */
export const getVillageOrSector = (who: string) => (data: Data): string | null => {
  if (isInBucharest(who)(data)) return getLabelledAnswer(data, `${who}_sector`, 'Sector');
  return isFilled(`${who}_city`)(data) ? getText(data, `${who}_village`) : null;
};

/**
 * The street part of an address, on one line: "Str. Lungă nr. 5, bl. A2, sc. 1, et. 3, ap. 12".
 * @param who whose address it is, the prefix of its keys
 * @param data the answers
 */
export const getStreetLine = (who: string, data: Data) => joinParts([
  joinParts([getText(data, `${who}_street`), getLabelledAnswer(data, `${who}_number`, 'nr.')], ' '),
  ...([['building', 'bl.'], ['entrance', 'sc.'], ['floor', 'et.'], ['apartment', 'ap.']] satisfies [string, string][]).map(([part, shortName]) => getLabelledAnswer(data, `${who}_${part}`, shortName)),
]);

const isInCapital = (who: string): When => (data) => /^bucure[sșş]ti$/i.test(String(data[`${who}_county`] ?? '').trim());

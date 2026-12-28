// Cluj-Napoca: request for a parking subscription in a multi-storey car park, for natural persons (code 700003).
// template.pdf: https://files.primariaclujnapoca.ro/2024/12/11/6-CERERE-PARCARE-PARKING-PF.pdf, linked from https://primariaclujnapoca.ro/cereri-tip-parcari/
// It replaces an older file (2018) that is still online but has no CNP, plate or chassis number.
import { getText } from '@formulare/engine/answers';
import { isAlwaysTrue, createOption } from '@formulare/engine/kit';
import type { Form } from '@formulare/engine/types';
import { applicant, car, common, finish, home, reply, submit } from './common';

/** Car parks with places for residents, as listed by the city hall. Hașdeu is missing because it has its own request. */
const GARAGES = ['Primăverii F.N.', 'Primăverii 8', 'Primăverii 20', 'Băișoara 1-3', 'Mehedinți 58A', 'Fabricii 4', 'Negoiu F.N.', 'Mogoșoaia 9'];

const form: Form = {
  ...common,
  fileName: (d) => `abonament-parking-${d.name || 'cerere'}`,
  unused: ['office_number', 'office_date', 'office_number_2', 'office_date_2', 'signature'], // filled in by the city hall; signed by hand
  steps: [
    applicant,
    home,
    {
      group: 'Locul de parcare', title: 'Ce mașină și în ce parking?',
      sections: [{ fields: [
        ...car,
        { key: 'garage', label: 'Parkingul', req: true, pdf: 'garage', suggest: GARAGES, hint: 'Pentru parkingul Hașdeu primăria are altă cerere.' },
        { key: 'garageBox', label: 'Parking', type: 'choice', options: [createOption('yes', 'Da', 'garage_box')], derive: { when: isAlwaysTrue, get: (d) => (getText(d, 'garage')?.trim() ? 'yes' : null) } },
      ] }],
    },
    reply,
    finish,
  ],
  after: () => ['Tipăriți ambele pagini și semnați pe pagina 2.', submit],
};

export default form;

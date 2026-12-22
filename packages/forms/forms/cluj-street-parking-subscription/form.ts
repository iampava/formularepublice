// Cluj-Napoca: request for a subscription for a neighbourhood parking place, for natural persons (code 700001).
// template.pdf: https://files.primariaclujnapoca.ro/2024/12/11/1-CERERE-PARCARE-STRADA-PF.pdf, linked from https://primariaclujnapoca.ro/cereri-tip-parcari/
import type { Form } from '@formulare/engine/types';
import { applicant, car, common, finish, home, reply, submit } from '../cluj-parking-subscription/common';

const form: Form = {
  ...common,
  fileName: (d) => `abonament-parcare-${d.name || 'cerere'}`,
  unused: ['office_number', 'office_date', 'signature'], // filled in by the city hall; signed by hand
  steps: [applicant, home, { group: 'Mașina', title: 'Pentru ce mașină?', sections: [{ fields: car }] }, reply, finish],
  after: () => ['Tipăriți cererea și semnați-o.', submit],
};

export default form;

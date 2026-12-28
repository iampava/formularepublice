// Cluj-Napoca: request for a subscription for a neighbourhood parking place, for natural persons (code 700001).
// template.pdf: https://files.primariaclujnapoca.ro/2024/12/11/1-CERERE-PARCARE-STRADA-PF.pdf, linked from https://primariaclujnapoca.ro/cereri-tip-parcari/
import { getText } from '@formulare/engine/answers';
import { getToday } from '@formulare/engine/dates';
import { createOption } from '@formulare/engine/kit';
import type { Form, When } from '@formulare/engine/types';

const wantsEmail: When = (answers) => getText(answers, 'reply') === 'email';

const form: Form = {
  prepare: ['Buletinul', 'Certificatul de înmatriculare al mașinii (talonul)'],
  fileName: (answers) => `abonament-parcare-${getText(answers, 'name') || 'cerere'}`,
  defaults: () => ({ signingDate: getToday() }),
  unused: ['office_number', 'office_date', 'signature'], // filled in by the city hall; signed by hand
  steps: [
    {
      group: 'Datele dvs.', title: 'Cine sunteți?',
      intro: 'Cererea se face pe numele celui trecut în certificatul de înmatriculare (talon) ca proprietar, coproprietar sau utilizator. Altfel nu este valabilă.',
      sections: [{ fields: [
        { key: 'name', label: 'Numele și prenumele', req: true, pdf: 'name', auto: 'name', hint: 'Ca în buletin' },
        { key: 'cnp', label: 'CNP', w: 3, req: true, check: 'cnp', numeric: true, pdf: 'cnp' },
        { key: 'phone', label: 'Telefon', w: 3, req: true, check: 'phone', tel: true, auto: 'tel', pdf: 'phone' },
      ] }],
    },
    {
      group: 'Datele dvs.', title: 'Unde locuiți în Cluj-Napoca?', intro: 'Domiciliul sau reședința lângă care cereți locul de parcare.',
      sections: [{ fields: [
        { key: 'street', label: 'Strada', w: 4, req: true, pdf: 'street', auto: 'address-line1' },
        { key: 'number', label: 'Nr.', w: 2, req: true, pdf: 'number' },
        { key: 'building', label: 'Bloc', w: 3, pdf: 'building' },
        { key: 'apartment', label: 'Apart.', w: 3, pdf: 'apartment' },
      ] }],
    },
    {
      group: 'Mașina', title: 'Pentru ce mașină?',
      sections: [{ fields: [
        { key: 'plate', label: 'Numărul de înmatriculare', req: true, pdf: 'plate', hint: 'Ex.: CJ 01 ABC' },
        { key: 'vin', label: 'Seria de șasiu', req: true, pdf: 'vin', hint: 'Este în talon, la litera E. De obicei are 17 caractere.' },
      ] }],
    },
    {
      group: 'Răspunsul', title: 'Vreți răspunsul pe e-mail?',
      sections: [{ fields: [
        { key: 'reply', type: 'choice', label: 'Răspunsul primăriei', req: true, options: [createOption('email', 'Da, pe e-mail', 'email_reply'), createOption('no', 'Nu')] },
        { key: 'email', label: 'Adresa de e-mail', req: true, check: 'email', auto: 'email', pdf: 'email', show: wantsEmail },
        { key: 'emailTerms', type: 'multi', label: 'Citiți și bifați ce acceptați', show: wantsEmail, options: [
          createOption('changes', 'Mă oblig să anunț primăria dacă se schimbă ceva la această adresă', 'email_changes'),
          createOption('consent', 'Sunt de acord ca primăria să trimită la această adresă orice informații, date personale, clarificări și completări', 'email_consent'),
          createOption('liability', 'Am luat la cunoștință că primăria nu răspunde dacă serverul de e-mail nu funcționează sau adresa este greșită', 'email_liability')] },
      ] }],
    },
    {
      group: 'Gata', title: 'Descărcați cererea', final: true,
      sections: [{ title: 'Ultimul detaliu', fields: [{ key: 'signingDate', label: 'Data semnării', type: 'date', long: true, req: true, pdf: 'signing_date' }] }],
    },
  ],
  attachments: () => [
    'Cartea de identitate',
    'Certificatul de înmatriculare, față și verso, cu ITP valabil',
    'Dacă este mașină de serviciu folosită permanent de dvs.: adeverință de la angajator',
    'Dacă mașina este bun comun al soților: certificatul de căsătorie',
    'Pentru persoane cu dizabilități sau reprezentanții lor legali: certificatul de încadrare în grad de handicap',
  ],
  after: () => [
    'Tipăriți cererea și semnați-o.',
    'Depuneți-o la registratura primăriei, pe str. Moților, sau la o primărie de cartier. Cererea se poate face și online, pe site-ul primăriei.',
  ],
};

export default form;

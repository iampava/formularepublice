// The questions that Cluj-Napoca's two parking requests share: the multi-storey one (code 700003) and the street one (code 700001).
import { createOption } from '@formulare/engine/kit';
import type { Data, Field, Form, Step, When } from '@formulare/engine/types';

const wantsEmail: When = (answers) => answers.reply === 'email';

export const applicantStep: Step = {
  group: 'Datele dvs.', title: 'Cine sunteți?',
  intro: 'Cererea se face pe numele celui trecut în certificatul de înmatriculare (talon) ca proprietar, coproprietar sau utilizator. Altfel nu este valabilă.',
  sections: [{ fields: [
    { key: 'name', label: 'Numele și prenumele', req: true, pdf: 'name', auto: 'name', hint: 'Ca în buletin' },
    { key: 'cnp', label: 'CNP', w: 3, req: true, check: 'cnp', numeric: true, pdf: 'cnp' },
    { key: 'phone', label: 'Telefon', w: 3, req: true, check: 'phone', tel: true, auto: 'tel', pdf: 'phone' },
  ] }],
};

export const homeStep: Step = {
  group: 'Datele dvs.', title: 'Unde locuiți în Cluj-Napoca?', intro: 'Domiciliul sau reședința lângă care cereți locul de parcare.',
  sections: [{ fields: [
    { key: 'street', label: 'Strada', w: 4, req: true, pdf: 'street', auto: 'address-line1' },
    { key: 'number', label: 'Nr.', w: 2, req: true, pdf: 'number' },
    { key: 'building', label: 'Bloc', w: 3, pdf: 'building' },
    { key: 'apartment', label: 'Apart.', w: 3, pdf: 'apartment' },
  ] }],
};

export const carFields: Field[] = [
  { key: 'plate', label: 'Numărul de înmatriculare', req: true, pdf: 'plate', hint: 'Ex.: CJ 01 ABC' },
  { key: 'vin', label: 'Seria de șasiu', req: true, pdf: 'vin', hint: 'Este în talon, la litera E. De obicei are 17 caractere.' },
];

export const replyStep: Step = {
  group: 'Răspunsul', title: 'Vreți răspunsul pe e-mail?',
  sections: [{ fields: [
    { key: 'reply', type: 'choice', label: 'Răspunsul primăriei', req: true, options: [createOption('email', 'Da, pe e-mail', 'email_reply'), createOption('no', 'Nu')] },
    { key: 'email', label: 'Adresa de e-mail', req: true, check: 'email', auto: 'email', pdf: 'email', show: wantsEmail },
    { key: 'emailTerms', type: 'multi', label: 'Citiți și bifați ce acceptați', show: wantsEmail, options: [
      createOption('changes', 'Mă oblig să anunț primăria dacă se schimbă ceva la această adresă', 'email_changes'),
      createOption('consent', 'Sunt de acord ca primăria să trimită la această adresă orice informații, date personale, clarificări și completări', 'email_consent'),
      createOption('liability', 'Am luat la cunoștință că primăria nu răspunde dacă serverul de e-mail nu funcționează sau adresa este greșită', 'email_liability')] },
  ] }],
};

export const finishStep: Step = {
  group: 'Gata', title: 'Descărcați cererea', final: true,
  sections: [{ title: 'Ultimul detaliu', fields: [{ key: 'signingDate', label: 'Data semnării', type: 'date', long: true, req: true, pdf: 'signing_date' }] }],
};

export const commonFormParts = {
  prepare: ['Buletinul', 'Certificatul de înmatriculare al mașinii (talonul)'],
  defaults: (): Data => {
    const now = new Date();
    return { signingDate: new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10) };
  },
  attachments: () => [
    'Cartea de identitate',
    'Certificatul de înmatriculare, față și verso, cu ITP valabil',
    'Dacă este mașină de serviciu folosită permanent de dvs.: adeverință de la angajator',
    'Dacă mașina este bun comun al soților: certificatul de căsătorie',
    'Pentru persoane cu dizabilități sau reprezentanții lor legali: certificatul de încadrare în grad de handicap',
  ],
} satisfies Partial<Form>;

export const submitInstructions = 'Depuneți-o la registratura primăriei, pe str. Moților, sau la o primărie de cartier. Cererea se poate face și online, pe site-ul primăriei.';

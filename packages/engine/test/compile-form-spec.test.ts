import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { compileFormSpec, findFormSpecProblems } from '../src/compile-form-spec';
import { formSpecSchema, type FormSpec, type Step } from '../src/form-spec';
import { applyAnswer, getAllFields, getErrorFor, isVisible, resolve } from '../src/model';
import { planMarks } from '../src/pdf';
import { requireValue } from '../src/required';
import type { Field } from '../src/types';

/** A small form spec around the given steps, with the rest left empty. */
function createFormSpec(
  /** The steps, the last of which should be final. */
  steps: Step[],
  /** Parts of the spec to set besides the steps. */
  overrides: Partial<FormSpec> = {},
): FormSpec {
  return formSpecSchema.parse({ specVersion: 1, prepare: [], fileName: 'cerere', defaults: {}, calculations: {}, steps, printed: [], attachments: [], after: [], ...overrides });
}

const accountStep: Step = {
  group: 'Plata', title: 'Contul', final: true,
  sections: [{ fields: [
    { type: 'text', key: 'lastName', label: 'Nume', pdf: 'lastName' },
    { type: 'text', key: 'firstName', label: 'Prenume' },
    { type: 'check', key: 'accountIsMine', label: 'Contul este pe numele meu' },
    { type: 'text', key: 'accountHolder', label: 'Pe numele cui este contul?', pdf: 'holder', required: true,
      calculate: { when: { var: ['accountIsMine'] }, value: { join: [[{ var: ['lastName'] }, { var: ['firstName'] }], ' '] } } },
    { type: 'choice', key: 'payment', label: 'Plata', options: [{ value: 'bank', label: 'Bancă', tick: 'bank' }, { value: 'post', label: 'Poștă' }] },
    { type: 'text', key: 'iban', label: 'IBAN', show: { '===': [{ var: ['payment'] }, 'bank'] }, pdf: 'iban' },
  ] }],
};

/** Finds a compiled field by its key, failing the test when there is none. */
function getCompiledField(
  /** The compiled form. */
  form: ReturnType<typeof compileFormSpec>,
  /** The key of the field. */
  fieldKey: string,
): Field {
  return requireValue(getAllFields(form).find((field) => field.key === fieldKey), `the field ${fieldKey}`);
}

describe('compileFormSpec', () => {
  const form = compileFormSpec(createFormSpec([accountStep]));

  test('a calculated question is hidden and gives its calculated value, not the stale typed one', () => {
    const data = { lastName: 'Ionescu', firstName: 'Maria', accountIsMine: true, accountHolder: 'Ion Popescu' };
    const accountHolder = getCompiledField(form, 'accountHolder');
    assert.equal(isVisible(accountHolder, data), false);
    assert.equal(resolve(form, accountHolder, data), 'Ionescu Maria');
    assert.equal(resolve(form, accountHolder, { ...data, accountIsMine: false }), 'Ion Popescu');
  });

  test('a hidden question is not required and writes nothing', () => {
    const data = { payment: 'post', iban: 'RO49AAAA1B31007593840000' };
    assert.equal(getErrorFor(getCompiledField(form, 'iban'), data), '');
    assert.deepEqual(planMarks(form, data), []);
  });

  test('ticks the box of the chosen option', () => {
    assert.deepEqual(planMarks(form, { payment: 'bank' }), [{ target: 'bank', tick: true }]);
  });

  test('hiding a step hides its fields', () => {
    const postStep: Step = {
      group: 'Poșta', title: 'Adresa poștală', show: { '===': [{ var: ['payment'] }, 'post'] },
      sections: [{ fields: [{ type: 'text', key: 'postalAddress', label: 'Adresa', pdf: 'postalAddress' }] }],
    };
    const twoStepForm = compileFormSpec(createFormSpec([postStep, accountStep]));
    const postalAddress = getCompiledField(twoStepForm, 'postalAddress');
    assert.equal(isVisible(postalAddress, { payment: 'post' }), true);
    assert.equal(isVisible(postalAddress, { payment: 'bank' }), false);
    assert.deepEqual(planMarks(twoStepForm, { payment: 'bank', postalAddress: 'Str. Lungă 1' }), [{ target: 'bank', tick: true }]);
  });

  test('printed values and ticks go on the paper', () => {
    const printedForm = compileFormSpec(createFormSpec([accountStep], {
      calculations: { fullName: { join: [[{ var: ['lastName'] }, { var: ['firstName'] }], ' '] } },
      printed: [{ pdf: 'signedName', value: { var: ['fullName'] } }, { tick: 'named', when: { filled: [{ var: ['lastName'] }] } }],
    }));
    assert.deepEqual(planMarks(printedForm, { lastName: 'Pop', firstName: 'Ana' }), [
      { target: 'lastName', text: 'POP' }, { target: 'signedName', text: 'POP ANA' }, { target: 'named', tick: true },
    ]);
  });

  test('defaults, file name, attachments and pages are worked out from the answers', () => {
    const fullForm = compileFormSpec(createFormSpec([accountStep], {
      defaults: { payment: 'bank', firstName: { cat: ['A', 'na'] } },
      fileName: { cat: ['cerere-', { var: ['lastName'] }] },
      attachments: [{ text: 'Buletinul' }, { text: 'Extrasul de cont', when: { '===': [{ var: ['payment'] }, 'bank'] } }],
      pages: [{ page: 0 }, { page: 1, when: { var: ['accountIsMine'] } }],
    }));
    assert.deepEqual(fullForm.defaults(), { payment: 'bank', firstName: 'Ana' });
    assert.equal(fullForm.fileName({ lastName: 'Pop' }), 'cerere-Pop');
    assert.deepEqual(fullForm.attachments({ payment: 'post' }), ['Buletinul']);
    assert.deepEqual(fullForm.attachments({ payment: 'bank' }), ['Buletinul', 'Extrasul de cont']);
    assert.deepEqual(fullForm.pages?.({ accountIsMine: false }), [0]);
  });

  test('printed phone numbers and IBANs lose their separators, and e-mails are written as typed', () => {
    const contactForm = compileFormSpec(createFormSpec([accountStep], { printed: [
      { pdf: 'phone', value: '0722 123-456', writtenAs: 'phone' }, { pdf: 'iban', value: 'ro49 aaaa 1b31', writtenAs: 'iban' },
      { pdf: 'email', value: 'Ana@Example.com', writtenAs: 'email' }, { pdf: 'name', value: 'Ana' },
    ] }));
    assert.deepEqual(planMarks(contactForm, {}), [
      { target: 'phone', text: '0722123456' }, { target: 'iban', text: 'RO49AAAA1B31' }, { target: 'email', text: 'Ana@Example.com' }, { target: 'name', text: 'ANA' },
    ]);
  });

  test('a date can suggest another answer, and null suggests nothing', () => {
    const saleStep: Step = { ...accountStep, sections: [{ fields: [
      { type: 'choice', key: 'reason', label: 'Motivul', options: [{ value: 'sold', label: 'Vândută' }, { value: 'scrapped', label: 'Casată' }] },
      { type: 'date', key: 'soldOn', label: 'Vândută la', fills: { contractDate: { if: [{ '===': [{ var: ['reason'] }, 'sold'] }, { var: ['soldOn'] }, null] } } },
      { type: 'date', key: 'contractDate', label: 'Data contractului' },
    ] }] };
    const saleForm = compileFormSpec(createFormSpec([saleStep]));
    assert.equal(applyAnswer(getCompiledField(saleForm, 'soldOn'), '2026-03-05', { reason: 'sold' }).contractDate, '2026-03-05');
    // The typed answer counts even when the answers do not hold it yet.
    assert.deepEqual(getCompiledField(saleForm, 'soldOn').fills?.('2026-03-06', { reason: 'sold' }), { contractDate: '2026-03-06' });
    const consentStep: Step = { ...accountStep, sections: [{ fields: [
      { type: 'check', key: 'sameName', label: 'Același nume', fills: { holder: { if: [{ var: ['sameName'] }, 'Ana', ''] } } },
      { type: 'text', key: 'holder', label: 'Titular' },
    ] }] };
    const consentForm = compileFormSpec(createFormSpec([consentStep]));
    // A tick keeps its type: unticking it is not read as the text "false".
    assert.equal(applyAnswer(getCompiledField(consentForm, 'sameName'), false, { sameName: true, holder: 'Ana' }).holder, '');
    // null suggests nothing.
    assert.equal(applyAnswer(getCompiledField(saleForm, 'soldOn'), '2026-03-05', { reason: 'scrapped' }).contractDate, undefined);
  });

  test('numbers are written as amounts are on Romanian papers', () => {
    const totalForm = compileFormSpec(createFormSpec([accountStep], { printed: [{ pdf: 'total', value: { '+': [0.1, 0.2] } }, { pdf: 'count', value: { '+': [1, 2] } }] }));
    assert.deepEqual(planMarks(totalForm, {}), [{ target: 'total', text: '0,30' }, { target: 'count', text: '3' }]);
  });

  test('a yes or no is never written out as text', () => {
    const yesForm = compileFormSpec(createFormSpec([accountStep], { printed: [{ pdf: 'named', value: { filled: [{ var: ['lastName'] }] } }] }));
    assert.deepEqual(planMarks(yesForm, { lastName: 'Pop' }), [{ target: 'lastName', text: 'POP' }]);
  });

  test('a ticked check box with a tick spot gets its X', () => {
    const consentStep: Step = { ...accountStep, sections: [{ fields: [{ type: 'check', key: 'consent', label: 'Sunt de acord', tick: 'consentBox' }] }] };
    const consentForm = compileFormSpec(createFormSpec([consentStep]));
    assert.deepEqual(planMarks(consentForm, { consent: true }), [{ target: 'consentBox', tick: true }]);
    assert.deepEqual(planMarks(consentForm, { consent: false }), []);
  });

  test('refuses a spec with problems', () => {
    assert.throws(() => compileFormSpec(createFormSpec([accountStep], { fileName: { var: ['nobody'] } })), /nobody/);
  });
});

describe('findFormSpecProblems', () => {
  test('finds nothing wrong with a sound spec', () => {
    assert.deepEqual(findFormSpecProblems(createFormSpec([accountStep])), []);
  });

  test('finds answers that depend on themselves, through calculations and conditions', () => {
    const problems = findFormSpecProblems(createFormSpec([accountStep], { calculations: { loop: { var: ['loop'] } } }));
    assert.deepEqual(problems, ['"loop" → "loop" depends on itself']);
    const shownWhenAnswered: Step = { ...accountStep, sections: [{ fields: [{ type: 'text', key: 'nickname', label: 'Poreclă', show: { filled: [{ var: ['nickname'] }] } }] }] };
    assert.deepEqual(findFormSpecProblems(createFormSpec([shownWhenAnswered])), ['"nickname" → "nickname" depends on itself']);
  });

  test('a question may be required depending on its own answer, since that does not decide the answer', () => {
    const selfRequired: Step = { ...accountStep, sections: [{ fields: [{ type: 'text', key: 'nickname', label: 'Poreclă', required: { filled: [{ var: ['nickname'] }] } }] }] };
    assert.deepEqual(findFormSpecProblems(createFormSpec([selfRequired])), []);
  });

  test('refuses defaults that read answers, and reads of headings', () => {
    const headingStep: Step = { ...accountStep, sections: [{ fields: [{ type: 'heading', key: 'title', label: 'Titlu' }, { type: 'text', key: 'name', label: 'Nume', show: { var: ['title'] } }] }] };
    assert.deepEqual(findFormSpecProblems(createFormSpec([headingStep], { defaults: { name: { var: ['title'] } } })), [
      'name.show reads "title", which is neither a question nor a calculation',
      'defaults.name reads "title", but defaults are filled in before anything is answered',
    ]);
  });

  test('only the last step can have no sections', () => {
    const downloadStep: Step = { group: 'Gata', title: 'Descărcați', final: true, sections: [] };
    assert.deepEqual(findFormSpecProblems(createFormSpec([accountStep, downloadStep].map((step) => ({ ...step, final: step === downloadStep })))), []);
    const emptyStep: Step = { group: 'A', title: 'Gol', sections: [] };
    assert.deepEqual(findFormSpecProblems(createFormSpec([emptyStep, accountStep])), ['The step "Gol" has no sections, which only the last step can do']);
  });

  test('finds reads of answers that do not exist, keys used twice and a missing last step', () => {
    const brokenStep: Step = {
      group: 'A', title: 'A',
      sections: [{ fields: [
        { type: 'text', key: 'name', label: 'Nume', show: { var: ['nobody'] } },
        { type: 'text', key: 'name', label: 'Nume', fills: { ghost: 'x' } },
      ] }],
    };
    const problems = findFormSpecProblems(createFormSpec([brokenStep], { calculations: { name: 'x' } }));
    assert.deepEqual(problems, [
      'The key "name" is used by more than one field',
      'The calculation "name" has the key of a field',
      'The form has 0 last steps (final: true) instead of one',
      'name.show reads "nobody", which is neither a question nor a calculation',
      'name fills in "ghost", which is not a field',
    ]);
  });
});

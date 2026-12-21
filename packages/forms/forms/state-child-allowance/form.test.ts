import assert from 'node:assert/strict';
import { test } from 'vitest';
import form from './form';
import { allFields, answer, errorFor, isVisible } from '@formulare/engine/model';
import { planMarks } from '@formulare/engine/pdf';
import type { Data } from '@formulare/engine/types';

const field = (key: string) => allFields(form).find((f) => f.key === key)!;
const textAt = (data: Data, target: string) => planMarks(form, data).find((m) => m.target === target)?.text;
const ticks = (data: Data, prefix = '') => planMarks(form, data).filter((m) => m.tick && String(m.target).startsWith(prefix)).map((m) => m.target);

test('nothing is ticked before the user answers', () => {
  assert.deepEqual(ticks(form.defaults()), []);
});

test('one role answer covers every child, unless it varies', () => {
  const data = { ...form.defaults(), childCount: '2', role: 'guardian' };
  assert.deepEqual(ticks(data, 'child'), ['child1.role.guardian', 'child2.role.guardian']);
  assert.equal(isVisible(field('child2_role'), data), false);
  const mixed = { ...data, role: 'varies', child1_role: 'naturalParent', child2_role: 'adoptiveParent', child3_role: 'curator' };
  assert.deepEqual(ticks(mixed, 'child'), ['child1.role.naturalParent', 'child2.role.adoptiveParent']);
  assert.ok(ticks(mixed).includes('attached.adoptionRuling'));
  assert.ok(!ticks(mixed).includes('attached.curatorship')); // there is no third child
  // Back to one child: the role is asked on that child's screen, not lost.
  assert.notEqual(errorFor(field('child1_role'), { ...form.defaults(), role: 'varies' }), '');
});

test('children take the surname of a parent, but not of a guardian', () => {
  const typed = (role: string) => answer(field('applicant_lastName'), 'Popescu', { ...form.defaults(), role });
  assert.equal(typed('naturalParent').child1_lastName, 'Popescu');
  assert.equal(typed('guardian').child1_lastName, undefined);
  assert.equal(textAt({ ...typed('naturalParent'), child1_firstName: 'Ana' }, 'child1.name'), 'POPESCU ANA');
});

test('the other parent: address copied, hidden answers dropped', () => {
  const data = { ...form.defaults(), role: 'naturalParent', otherParent: 'yes', otherParent_lastName: 'Ionescu',
    applicant_county: 'Iași', applicant_city: 'Miroslava', applicant_village: 'Uricani', applicant_street: 'Unu' };
  assert.equal(textAt(data, 'otherParent.locality'), 'URICANI, MIROSLAVA');
  assert.equal(textAt(data, 'otherParent.street'), 'UNU');
  assert.equal(textAt({ ...data, otherParent_sameAddress: false, otherParent_city: 'Vaslui' }, 'otherParent.locality'), 'VASLUI');
  for (const change of [{ otherParent: 'no' }, { role: 'guardian' }]) {
    assert.ok(!planMarks(form, { ...data, ...change }).some((m) => String(m.target).startsWith('otherParent')));
  }
  assert.ok(ticks({ ...data, otherParent: 'deceased' }).includes('attached.deathCertificate'));
});

test('papers follow from the answers', () => {
  const data = { ...form.defaults(), role: 'naturalParent' };
  assert.deepEqual(ticks(data, 'attached'), ['attached.birthCertificate', 'attached.applicantId']);
  assert.ok(ticks({ ...data, child1_disability: 'yes' }).includes('attached.disabilityCertificate'));
  assert.ok(ticks({ ...data, extraPapers: ['divorceRuling'] }).includes('attached.divorceRuling'));
  assert.ok(!ticks({ ...data, role: 'guardian', extraPapers: ['divorceRuling'] }).includes('attached.divorceRuling'));
  assert.ok(ticks({ ...data, role: 'fosterCarer', placementPaper: ['emergency'] }).includes('attached.emergencyPlacement'));
  assert.ok(!ticks({ ...data, placementPaper: ['emergency'] }).includes('attached.emergencyPlacement'));
});

test('the account goes under the chosen kind only', () => {
  const data = { ...form.defaults(), payment: 'card', iban: 'RO49 AAAA 1B31 0075 9384 0000', bank: 'BCR' };
  assert.equal(textAt(data, 'payment.card.iban'), 'RO49AAAA1B31007593840000');
  assert.equal(textAt(data, 'payment.account.iban'), undefined);
  assert.equal(textAt({ ...data, payment: 'postal' }, 'payment.card.iban'), undefined);
});

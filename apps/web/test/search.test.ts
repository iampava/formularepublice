import assert from 'node:assert/strict';
import { test } from 'vitest';
import { isListed } from '../src/lib/search';

const none = { query: '', city: '', institution: '' };
const local = { title: 'Ajutor de urgență', description: '', institution: 'DAS', keywords: 'înmormântare', cities: ['Iași'] };
const nationwide = { ...local, title: 'Alocație', cities: [] };

test('search ignores diacritics, case and word order', () => {
  assert.ok(isListed(local, { ...none, query: 'URGENTA ajutor' }));
  assert.ok(isListed(local, { ...none, query: 'inmormantare iasi' }));
  assert.ok(!isListed(local, { ...none, query: 'pașaport' }));
});

test('a city shows its own forms and the nationwide ones', () => {
  assert.ok(isListed(local, { ...none, city: 'Iași' }));
  assert.ok(!isListed(local, { ...none, city: 'București' }));
  assert.ok(isListed(nationwide, { ...none, city: 'București' }));
});

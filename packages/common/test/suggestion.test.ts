import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getHumanCheckQuestionText, humanCheckQuestionIds, isHumanCheckAnswerCorrect, pickHumanCheckQuestionId } from '../src/human-check.ts';
import { getSuggestionFieldErrors, suggestionSchema, type SuggestionInput } from '../src/suggestion.ts';

const validSuggestion: SuggestionInput = {
  formName: '  Cerere pentru cartea de identitate ',
  institution: '',
  pdfUrl: 'https://www.primariaclujnapoca.ro/wp-content/uploads/cerere.pdf',
  email: ' ',
  humanCheckQuestionId: 'capital',
  humanCheckAnswer: 'București',
};

test('a valid suggestion comes out trimmed, with empty optional fields as null', () => {
  assert.deepEqual(suggestionSchema.parse(validSuggestion), {
    formName: 'Cerere pentru cartea de identitate',
    institution: null,
    pdfUrl: 'https://www.primariaclujnapoca.ro/wp-content/uploads/cerere.pdf',
    email: null,
    humanCheckQuestionId: 'capital',
    humanCheckAnswer: 'București',
  });
});

test('the link to the PDF is required and must be a web address', () => {
  for (const pdfUrl of ['', '   ', 'primaria.ro/cerere.pdf', 'ftp://primaria.ro/cerere.pdf', 'javascript:alert(1)', 'https://localhost/cerere.pdf']) {
    const parseResult = suggestionSchema.safeParse({ ...validSuggestion, pdfUrl });
    assert.equal(parseResult.success, false, pdfUrl);
    if (!parseResult.success) assert.deepEqual(Object.keys(getSuggestionFieldErrors(parseResult.error)), ['pdfUrl'], pdfUrl);
  }
  assert.ok(suggestionSchema.safeParse({ ...validSuggestion, pdfUrl: 'http://www.anaf.ro/formulare/230.pdf' }).success);
});

test('a wrong answer to the human check is refused under its own field', () => {
  const parseResult = suggestionSchema.safeParse({ ...validSuggestion, humanCheckAnswer: 'Cluj' });
  assert.equal(parseResult.success, false);
  if (parseResult.success) return;
  assert.deepEqual(getSuggestionFieldErrors(parseResult.error), { humanCheckAnswer: 'Răspunsul nu este corect. Mai încercați o dată.' });
});

test('a question we never asked is refused', () => {
  const parseResult = suggestionSchema.safeParse({ ...validSuggestion, humanCheckQuestionId: 'made-up' });
  assert.equal(parseResult.success, false);
  if (parseResult.success) return;
  assert.deepEqual(Object.keys(getSuggestionFieldErrors(parseResult.error)), ['humanCheckQuestionId']);
});

test('answers ignore case, diacritics and punctuation', () => {
  for (const typedAnswer of ['București', 'bucuresti', '  BUCUREȘTI! ', 'Bucureşti']) assert.ok(isHumanCheckAnswerCorrect('capital', typedAnswer), typedAnswer);
  assert.ok(!isHumanCheckAnswerCorrect('capital', 'Iași'));
});

test('every question can be picked, and has a text to show', () => {
  const pickedIds = humanCheckQuestionIds.map((_, questionIndex) => pickHumanCheckQuestionId(() => questionIndex / humanCheckQuestionIds.length));
  assert.deepEqual(pickedIds, [...humanCheckQuestionIds]);
  assert.equal(pickHumanCheckQuestionId(() => 0.999999), humanCheckQuestionIds.at(-1));
  for (const questionId of humanCheckQuestionIds) assert.ok(getHumanCheckQuestionText(questionId).endsWith('?'), questionId);
});

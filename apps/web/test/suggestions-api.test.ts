// Integration test: POST /api/suggestions against a real Postgres (PGlite, Postgres compiled to WebAssembly), with the real migrations applied.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import type { SuggestionInput } from '@formulare/common/suggestion';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';
import { createDatabaseClient, type DatabaseClient } from '../src/lib/database';
import { saveSuggestionFromRequest } from '../src/lib/suggestions-api';

const migrationsFolder = join(import.meta.dirname, '../prisma/migrations');

const validSuggestion: SuggestionInput = {
  formName: 'Cerere pentru cartea de identitate',
  institution: 'DEPABD',
  pdfUrl: 'https://depabd.mai.gov.ro/cerere-ci.pdf',
  email: 'ana@example.com',
  humanCheckQuestionId: 'capital',
  humanCheckAnswer: 'Bucuresti',
};

let embeddedDatabase: PGlite;
let databaseServer: PGLiteSocketServer;
let databaseClient: DatabaseClient;

beforeAll(async () => {
  embeddedDatabase = await PGlite.create();
  const migrationEntries = await readdir(migrationsFolder, { withFileTypes: true });
  for (const migrationName of migrationEntries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort()) {
    await embeddedDatabase.exec(await readFile(join(migrationsFolder, migrationName, 'migration.sql'), 'utf8'));
  }
  databaseServer = new PGLiteSocketServer({ db: embeddedDatabase, host: '127.0.0.1', port: 0 });
  await databaseServer.start();
  databaseClient = createDatabaseClient(`postgresql://postgres@${databaseServer.getServerConn()}/postgres?sslmode=disable`);
});

beforeEach(async () => {
  await databaseClient.suggestion.deleteMany();
});

afterAll(async () => {
  await databaseClient.$disconnect();
  await databaseServer.stop();
  await embeddedDatabase.close();
});

test('a valid suggestion is stored, trimmed, without the human check', async () => {
  const response = await postSuggestion(JSON.stringify({ ...validSuggestion, formName: '  Cerere pentru cartea de identitate  ', institution: ' ' }));
  assert.equal(response.status, 201);
  const storedSuggestions = await databaseClient.suggestion.findMany();
  assert.equal(storedSuggestions.length, 1);
  const storedSuggestion = storedSuggestions.at(0);
  assert.deepEqual(await response.json(), { suggestionId: storedSuggestion?.id });
  assert.deepEqual(
    { formName: storedSuggestion?.formName, institution: storedSuggestion?.institution, pdfUrl: storedSuggestion?.pdfUrl, email: storedSuggestion?.email },
    { formName: 'Cerere pentru cartea de identitate', institution: null, pdfUrl: 'https://depabd.mai.gov.ro/cerere-ci.pdf', email: 'ana@example.com' },
  );
});

test('a wrong answer to the human check stores nothing and says which field is wrong', async () => {
  const response = await postSuggestion(JSON.stringify({ ...validSuggestion, humanCheckAnswer: 'Paris' }));
  assert.equal(response.status, 422);
  assert.deepEqual(await response.json(), { fieldErrors: { humanCheckAnswer: 'Răspunsul nu este corect. Mai încercați o dată.' } });
  assert.equal(await databaseClient.suggestion.count(), 0);
});

test('a suggestion without a link to the PDF is refused', async () => {
  const response = await postSuggestion(JSON.stringify({ ...validSuggestion, pdfUrl: '' }));
  assert.equal(response.status, 422);
  assert.deepEqual(Object.keys(await response.json()), ['fieldErrors']);
  assert.equal(await databaseClient.suggestion.count(), 0);
});

test('a body that is not JSON, has extra fields or is too large is refused', async () => {
  assert.equal((await postSuggestion('{')).status, 422);
  assert.equal((await postSuggestion(JSON.stringify({ ...validSuggestion, isAdmin: true }))).status, 422);
  assert.equal((await postSuggestion(JSON.stringify({ ...validSuggestion, formName: 'x'.repeat(20_000) }))).status, 413);
  assert.equal(await databaseClient.suggestion.count(), 0);
});

/** Sends a suggestion the way the "suggest a form" box does. */
async function postSuggestion(
  /** The body; plain text so tests can send broken JSON. */
  requestText: string,
): Promise<Response> {
  const request = new Request('https://formularepublice.ro/api/suggestions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: requestText });
  return saveSuggestionFromRequest(request, databaseClient);
}

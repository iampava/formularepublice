// What `POST /api/suggestions` does, apart from the Astro route, so tests can call it with their own database.
import { parseJson } from '@formulare/common/json';
import { getSuggestionFieldErrors, type SuggestionRejection, suggestionSchema } from '@formulare/common/suggestion';
import type { DatabaseClient } from './database';

/** A suggestion is a few short lines; anything bigger is not one of ours. */
const maxSuggestionBytes = 16 * 1024;

/** Checks a suggestion with the same rules as the form, human check included, and stores it. */
export async function saveSuggestionFromRequest(
  /** The request the "suggest a form" box sent, with the suggestion as JSON. */
  request: Request,
  /** Where to store it. */
  databaseClient: DatabaseClient,
): Promise<Response> {
  // The header turns away most large bodies before reading them; the byte count catches a body that lies about its size.
  if (Number(request.headers.get('Content-Length') ?? 0) > maxSuggestionBytes) return createTooLargeResponse();
  const requestBytes = await request.arrayBuffer();
  if (requestBytes.byteLength > maxSuggestionBytes) return createTooLargeResponse();
  const requestText = new TextDecoder().decode(requestBytes);

  // Text that is not JSON parses to null, which the schema refuses like any other bad body.
  const parseResult = suggestionSchema.safeParse(parseJson(requestText));
  if (!parseResult.success) {
    const rejection: SuggestionRejection = { fieldErrors: getSuggestionFieldErrors(parseResult.error) };
    return Response.json(rejection, { status: 422 });
  }
  const { formName, institution, pdfUrl, email } = parseResult.data;
  const savedSuggestion = await databaseClient.suggestion.create({ data: { formName, institution, pdfUrl, email }, select: { id: true } });
  return Response.json({ suggestionId: savedSuggestion.id }, { status: 201 });
}

function createTooLargeResponse(): Response {
  return Response.json({ message: 'Too large' }, { status: 413 });
}

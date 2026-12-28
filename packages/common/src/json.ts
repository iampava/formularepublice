// Reading JSON from text that may not be JSON, such as a request body or something saved in the browser.

/** Parses JSON without throwing: returns what the text holds, or null when it is not JSON. Check the result with a zod schema. */
export function parseJson(
  /** Text that should hold JSON. */
  jsonText: string,
): unknown {
  try {
    return JSON.parse(jsonText);
  } catch {
    return null;
  }
}

// For values the code knows are there but TypeScript cannot prove it, such as the last part of an address that always has one.

/**
 * Returns the value when there is one, and throws otherwise. Use it instead of a `!` assertion,
 * so a broken assumption fails at once with a message saying which one.
 */
export function requireValue<Value>(
  /** The value that has to be there. */
  value: Value | null | undefined,
  /** What was missing, written so it reads well after "Missing: ". */
  missingDescription: string,
): Value {
  if (value == null) throw new Error(`Missing: ${missingDescription}`);
  return value;
}

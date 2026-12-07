export type KeyState = { payload: string; key: string };

/**
 * Same content → same Idempotency-Key, so a retry after a dropped response
 * returns the first booking instead of making a second. Changed content → new key.
 */
export function nextIdempotencyKey(prev: KeyState | null, payload: string, uuid: () => string = () => crypto.randomUUID()): KeyState {
  return prev && prev.payload === payload ? prev : { payload, key: uuid() };
}

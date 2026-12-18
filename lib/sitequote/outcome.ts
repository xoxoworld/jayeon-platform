/**
 * What a delivery to sitequote leads to (spec: stage 7, jayeon side). Pure, so every
 * branch of the retry rules is a unit test.
 */
export type SendResult =
  | { kind: "http"; status: number; retryAfterSec: number | null }
  | { kind: "timeout" }
  | { kind: "network" };

export type ForwardUpdate = {
  forward_status: "sent" | "pending" | "failed";
  forward_attempts: number;
  /** ISO time of the next try; null once sent or failed. */
  forward_next_at: string | null;
  forward_error: string | null;
  forwarded_at: string | null;
};

const MIN = 60_000;
/** Wait after the 1st, 2nd, … failed attempt. */
export const BACKOFF_MS: readonly number[] = [5 * MIN, 15 * MIN, 60 * MIN, 180 * MIN, 360 * MIN, 720 * MIN];
/** The 7th failed attempt is final (about a day after the first). */
export const MAX_ATTEMPTS = 7;
/**
 * Sending again gets the same answer: the request itself or the key is wrong. Any 3xx is
 * permanent too: the client does not follow redirects, so one means the URL setting is wrong.
 */
const PERMANENT = new Set([400, 401, 403, 413, 422]);

export function nextForwardState(result: SendResult, previousAttempts: number, now: Date): ForwardUpdate {
  const attempts = previousAttempts + 1;
  if (result.kind === "http" && (result.status === 200 || result.status === 201)) {
    return { forward_status: "sent", forward_attempts: attempts, forward_next_at: null, forward_error: null, forwarded_at: now.toISOString() };
  }
  const error = result.kind === "http" ? `http_${result.status}` : result.kind;
  const permanent =
    result.kind === "http" && (PERMANENT.has(result.status) || (result.status >= 300 && result.status < 400));
  if (permanent || attempts >= MAX_ATTEMPTS) {
    return { forward_status: "failed", forward_attempts: attempts, forward_next_at: null, forward_error: error, forwarded_at: null };
  }
  let wait = BACKOFF_MS[Math.min(previousAttempts, BACKOFF_MS.length - 1)]!;
  if (result.kind === "http" && result.status === 429 && result.retryAfterSec !== null) {
    wait = Math.max(wait, result.retryAfterSec * 1000);
  }
  return {
    forward_status: "pending",
    forward_attempts: attempts,
    forward_next_at: new Date(now.getTime() + wait).toISOString(),
    forward_error: error,
    forwarded_at: null,
  };
}

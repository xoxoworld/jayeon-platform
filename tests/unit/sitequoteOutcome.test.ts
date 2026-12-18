import { describe, expect, it } from "vitest";
import { BACKOFF_MS, MAX_ATTEMPTS, nextForwardState } from "@/lib/sitequote/outcome";

const now = new Date("2026-12-18T00:00:00Z");
const at = (ms: number) => new Date(now.getTime() + ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;

describe("nextForwardState", () => {
  it.each([201, 200])("%i is sent", (status) => {
    expect(nextForwardState({ kind: "http", status, retryAfterSec: null }, 2, now)).toEqual({
      forward_status: "sent",
      forward_attempts: 3,
      forward_next_at: null,
      forward_error: null,
      forwarded_at: now.toISOString(),
    });
  });

  it.each([301, 302, 307, 308])("a %i redirect means a wrong SITEQUOTE_API_URL and fails at once", (status) => {
    expect(nextForwardState({ kind: "http", status, retryAfterSec: null }, 0, now)).toMatchObject({
      forward_status: "failed",
      forward_error: `http_${status}`,
    });
  });

  it.each([400, 401, 403, 413, 422])("%i fails at once", (status) => {
    expect(nextForwardState({ kind: "http", status, retryAfterSec: null }, 0, now)).toMatchObject({
      forward_status: "failed",
      forward_attempts: 1,
      forward_next_at: null,
      forward_error: `http_${status}`,
      forwarded_at: null,
    });
  });

  it("retries 503, a timeout and a network error on the backoff ladder", () => {
    expect(nextForwardState({ kind: "http", status: 503, retryAfterSec: null }, 0, now)).toEqual({
      forward_status: "pending",
      forward_attempts: 1,
      forward_next_at: at(5 * MIN),
      forward_error: "http_503",
      forwarded_at: null,
    });
    expect(nextForwardState({ kind: "timeout" }, 1, now)).toMatchObject({
      forward_status: "pending",
      forward_attempts: 2,
      forward_next_at: at(15 * MIN),
      forward_error: "timeout",
    });
    expect(nextForwardState({ kind: "network" }, 5, now)).toMatchObject({
      forward_status: "pending",
      forward_attempts: 6,
      forward_next_at: at(12 * HOUR),
      forward_error: "network",
    });
  });

  it("the ladder is 5m, 15m, 1h, 3h, 6h, 12h and the seventh failure is final", () => {
    expect(BACKOFF_MS).toEqual([5 * MIN, 15 * MIN, HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR]);
    expect(MAX_ATTEMPTS).toBe(7);
    expect(nextForwardState({ kind: "timeout" }, 6, now)).toEqual({
      forward_status: "failed",
      forward_attempts: 7,
      forward_next_at: null,
      forward_error: "timeout",
      forwarded_at: null,
    });
  });

  it("a 429 waits for Retry-After when it is longer than the backoff", () => {
    expect(nextForwardState({ kind: "http", status: 429, retryAfterSec: 50_000 }, 0, now).forward_next_at).toBe(
      at(50_000_000),
    );
    expect(nextForwardState({ kind: "http", status: 429, retryAfterSec: 10 }, 0, now).forward_next_at).toBe(at(5 * MIN));
  });
});

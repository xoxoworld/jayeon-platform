import type { Booking, BookingInput, Slot } from "./types";

/** API error ({ error: { code, message, details? } }), or status 0 with NETWORK / TIMEOUT. */
export class VisitApiError extends Error {
  /** VALIDATION_FAILED: one entry per zod issue, path is the field name (e.g. "phone"). */
  details?: { path: string; message: string }[];
  retryAfter?: number;
  /** X-Request-Id sent with the call (server-side admin calls), to find it in both services' logs. */
  requestId?: string;
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "VisitApiError";
  }
}

export async function request(url: string, init: RequestInit, timeoutMs?: number): Promise<Response> {
  const signals = [init.signal, timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined].filter((s): s is AbortSignal => !!s);
  try {
    return await fetch(url, { ...init, signal: signals.length ? AbortSignal.any(signals) : undefined });
  } catch (e) {
    // By name, not instanceof: DOMException can come from another realm (jsdom, iframes).
    const name = (e as { name?: string } | null)?.name;
    if (name === "TimeoutError") throw new VisitApiError(0, "TIMEOUT", "응답 시간이 초과되었습니다.");
    if (name === "AbortError") throw e;
    throw new VisitApiError(0, "NETWORK", "네트워크 오류입니다.");
  }
}

export async function fail(res: Response): Promise<never> {
  const body = await res.json().catch(() => null);
  const e = body?.error;
  const err = new VisitApiError(res.status, e?.code ?? "UNKNOWN", e?.message ?? `HTTP ${res.status}`);
  if (Array.isArray(e?.details)) err.details = e.details;
  const retryAfter = Number(res.headers.get("Retry-After"));
  if (retryAfter > 0) err.retryAfter = retryAfter;
  throw err;
}

/** GET /slots. Waits up to 75 s by default: a sleeping free Render instance takes about a minute to wake. */
export async function fetchSlots(baseUrl: string, opts: { signal?: AbortSignal; timeoutMs?: number } = {}): Promise<Slot[]> {
  const res = await request(`${baseUrl}/slots`, { signal: opts.signal }, opts.timeoutMs ?? 75_000);
  if (!res.ok) return fail(res);
  return ((await res.json()) as { slots: Slot[] }).slots;
}

export async function createBooking(baseUrl: string, input: BookingInput, idempotencyKey: string): Promise<Booking> {
  const res = await request(`${baseUrl}/bookings`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(input),
  });
  if (res.status !== 201 && res.status !== 200) return fail(res);
  return (await res.json()) as Booking;
}

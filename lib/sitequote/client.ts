import { randomUUID } from "node:crypto";
import { log } from "@/lib/log";
import { INQUIRY_CATEGORIES } from "@/lib/inquiries/constants";
import type { SendResult } from "./outcome";

/** A claimed inquiry, as claim_inquiry_forwards returns it. */
export type ForwardInquiry = {
  id: string;
  name: string;
  phone: string;
  category: string | null;
  area: string | null;
  detail: string;
  forward_attempts: number;
};

export type SitequoteConfig = { url: string; key: string };

/** Both values, or null: without them nothing is sent and inquiries stay pending. */
export function sitequoteConfig(env: Record<string, string | undefined> = process.env): SitequoteConfig | null {
  const url = env.SITEQUOTE_API_URL?.trim().replace(/\/+$/, "");
  const key = env.SITEQUOTE_INTEGRATION_KEY?.trim();
  return url && key ? { url, key } : null;
}

/** Long enough to wake sitequote's sleeping Render instance. */
const TIMEOUT_MS = 75_000;

/**
 * One delivery. Never throws: every outcome comes back as a SendResult. Logs carry ids and
 * status only, never the visitor's name, phone, text or the key.
 */
export async function sendToSitequote(
  inquiry: ForwardInquiry,
  config: SitequoteConfig,
  opts: { timeoutMs?: number; fetch?: typeof fetch } = {},
): Promise<SendResult> {
  const requestId = `jy-${randomUUID()}`;
  const started = Date.now();
  const category = INQUIRY_CATEGORIES.find((c) => c.code === inquiry.category)?.label;
  const body = {
    name: inquiry.name,
    phone: inquiry.phone,
    ...(category ? { category } : {}),
    ...(inquiry.area ? { region: inquiry.area } : {}),
    description: inquiry.detail,
  };
  const fields = { inquiryId: inquiry.id, requestId };
  let result: SendResult;
  try {
    const res = await (opts.fetch ?? fetch)(`${config.url}/v1/integrations/inquiries`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.key}`,
        "Idempotency-Key": inquiry.id,
        "X-Request-Id": requestId,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(opts.timeoutMs ?? TIMEOUT_MS),
      // A redirect means SITEQUOTE_API_URL is wrong (http://, a doubled /v1): fail at once instead
      // of following it to a 404/405 that is only retried for a day.
      redirect: "manual",
    });
    const retryAfter = res.headers.get("retry-after");
    result = { kind: "http", status: res.status, retryAfterSec: retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : null };
  } catch (err) {
    // An abort from AbortSignal.timeout is a DOMException, which is not always an Error subclass.
    const name = (err as { name?: unknown } | null)?.name;
    result = { kind: name === "TimeoutError" ? "timeout" : "network" };
  }
  const outcome = result.kind === "http" ? { status: result.status } : { kind: result.kind };
  const line = { ...fields, ...outcome, durationMs: Date.now() - started };
  if (result.kind === "http" && (result.status === 200 || result.status === 201)) log.info("sitequote delivery", line);
  else log.warn("sitequote delivery failed", line);
  return result;
}

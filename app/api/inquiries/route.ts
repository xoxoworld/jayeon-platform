import { after } from "next/server";
import { log } from "@/lib/log";
import { claimForwards, saveForward, submitInquiry } from "@/lib/supabase/admin";
import { sendToSitequote, sitequoteConfig } from "@/lib/sitequote/client";
import { forwardInquiries } from "@/lib/sitequote/forward";
import { apiError, INTERNAL_MESSAGE } from "@/lib/inquiries/http";
import { clientIp, hashIp } from "@/lib/inquiries/ip";
import { fieldErrors, inquiryInputSchema } from "@/lib/inquiries/schema";

const MAX_BODY_BYTES = 10 * 1024;
/** The delivery after the response may wait for sitequote to wake (Render cold start, up to 75 s). */
export const maxDuration = 90;

/**
 * Public inquiry endpoint. Order matters: cheap rejections first, the honeypot
 * before validation (bots get a fake success, no signal), the DB last.
 */
export async function POST(request: Request): Promise<Response> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return apiError(400, "bad_request", "요청이 너무 큽니다.");
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
    return apiError(400, "bad_request", "요청이 너무 큽니다.");
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return apiError(400, "bad_request", "JSON 형식의 요청이 필요합니다.");
  }
  if (typeof body !== "object" || body === null) return apiError(400, "bad_request", "JSON 객체가 필요합니다.");

  if ((body as { botcheck?: unknown }).botcheck) return Response.json({ ok: true }, { status: 201 });

  const parsed = inquiryInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(422, "validation_failed", "입력 내용을 확인해 주세요.", { fields: fieldErrors(parsed.error) });
  }

  const salt = process.env.RATE_LIMIT_SALT;
  if (!salt) {
    log.error("RATE_LIMIT_SALT is not set");
    return apiError(500, "internal", INTERNAL_MESSAGE);
  }

  const result = await submitInquiry(parsed.data, hashIp(clientIp(request.headers), salt));
  if (result.ok) {
    // After the response: the visitor never waits on sitequote. What fails here is retried by
    // the cron route (GET /api/cron/forward-inquiries).
    const id = result.id;
    after(() =>
      forwardInquiries(
        { claim: claimForwards, save: saveForward, send: sendToSitequote, now: () => new Date() },
        { id, limit: 1, config: sitequoteConfig() },
      ),
    );
    return Response.json({ ok: true }, { status: 201 });
  }
  if (result.reason === "rate_limited") {
    const minutes = Number.parseInt(process.env.RATE_LIMIT_WINDOW_MINUTES ?? "", 10) || 10;
    return apiError(429, "rate_limited", "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.", {
      retryAfter: minutes * 60,
    });
  }
  return apiError(500, "internal", INTERNAL_MESSAGE);
}

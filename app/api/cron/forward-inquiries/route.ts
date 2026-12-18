import { createHash, timingSafeEqual } from "node:crypto";
import { claimForwards, saveForward } from "@/lib/supabase/admin";
import { sendToSitequote, sitequoteConfig } from "@/lib/sitequote/client";
import { forwardInquiries } from "@/lib/sitequote/forward";

/** Up to 5 deliveries in parallel, each waiting at most 75 s for a sleeping sitequote. */
export const maxDuration = 90;

const BATCH = 5;
const digest = (value: string) => createHash("sha256").update(value).digest();

/** Constant time; an unset secret matches nothing. */
function keyMatches(key: string | null): boolean {
  const secret = process.env.FORWARD_CRON_SECRET;
  if (!secret || !key) return false;
  return timingSafeEqual(digest(key), digest(secret));
}

/**
 * Retries sitequote deliveries that are due. UptimeRobot calls it every 5 minutes; its free plan
 * cannot send headers, so the secret is in the URL. A wrong key looks like no route at all (404).
 * Otherwise always 200, so a sitequote outage never reads as a jayeon outage. With nothing due it
 * does not call sitequote, so a sleeping instance stays asleep.
 */
export async function GET(request: Request): Promise<Response> {
  if (!keyMatches(new URL(request.url).searchParams.get("key"))) return new Response(null, { status: 404 });
  const summary = await forwardInquiries(
    { claim: claimForwards, save: saveForward, send: sendToSitequote, now: () => new Date() },
    { limit: BATCH, config: sitequoteConfig() },
  );
  return Response.json(summary, { headers: { "Cache-Control": "no-store" } });
}

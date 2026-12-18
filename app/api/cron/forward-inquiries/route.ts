import { createHash, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { log } from "@/lib/log";
import { claimForwards, saveForward } from "@/lib/supabase/admin";
import { sendToSitequote, sitequoteConfig } from "@/lib/sitequote/client";
import { claimDue, deliverClaimed } from "@/lib/sitequote/forward";

/** Up to 5 deliveries in parallel after the answer, each waiting at most 75 s for a sleeping sitequote. */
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
 * Otherwise it claims what is due and answers 200 { due } at once; the sending happens after the
 * answer, so a sitequote waking up (about a minute) never makes UptimeRobot time out and report
 * jayeon down. Results go to the logs and the rows. With nothing due it does not call sitequote,
 * so a sleeping instance stays asleep.
 */
export async function GET(request: Request): Promise<Response> {
  if (!keyMatches(new URL(request.url).searchParams.get("key"))) return new Response(null, { status: 404 });
  const config = sitequoteConfig();
  const rows = await claimDue({ claim: claimForwards }, { limit: BATCH, config });
  if (config && rows.length > 0) {
    after(async () => {
      const summary = await deliverClaimed({ save: saveForward, send: sendToSitequote, now: () => new Date() }, rows, config);
      log.info("sitequote retry batch", summary);
    });
  }
  return Response.json({ due: rows.length }, { headers: { "Cache-Control": "no-store" } });
}

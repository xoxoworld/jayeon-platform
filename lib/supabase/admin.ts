import "server-only";
import { createClient } from "@supabase/supabase-js";
import { log } from "@/lib/log";
import type { InquiryInput } from "@/lib/inquiries/schema";

/**
 * The only app module that holds the service role key. It exposes exactly one
 * operation, and only app/api/inquiries/route.ts may import it
 * (tests/unit/serviceRoleIsolation.test.ts). The key itself has full DB
 * rights: this isolation is enforced in code and tests, not by Postgres.
 */
function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

const envInt = (name: string, fallback: number) => {
  const n = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export async function submitInquiry(
  input: InquiryInput,
  ipHash: string,
): Promise<{ ok: true; id: string } | { ok: false; reason: "rate_limited" | "error" }> {
  try {
    const { data, error } = await serviceClient().rpc("submit_inquiry", {
      p_ip_hash: ipHash,
      p_name: input.name,
      p_phone: input.phone,
      p_category: input.category,
      p_area: input.area,
      p_detail: input.detail,
      p_window_max: envInt("RATE_LIMIT_WINDOW_MAX", 3),
      p_window_minutes: envInt("RATE_LIMIT_WINDOW_MINUTES", 10),
      p_daily_max: envInt("RATE_LIMIT_DAILY_MAX", 200),
    });
    if (error) {
      if (error.message.includes("rate_limited")) return { ok: false, reason: "rate_limited" };
      log.error("submit_inquiry failed", { code: error.code, message: error.message });
      return { ok: false, reason: "error" };
    }
    return { ok: true, id: data as string };
  } catch (err) {
    log.error("submit_inquiry threw", { err });
    return { ok: false, reason: "error" };
  }
}

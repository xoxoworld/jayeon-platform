import { log } from "@/lib/log";
import type { ForwardInquiry, SitequoteConfig } from "./client";
import { nextForwardState, type ForwardUpdate, type SendResult } from "./outcome";

/** DB access and sending, passed in by the two routes that may use the service role. */
export type ForwardDeps = {
  claim: (opts: { id?: string; limit: number }) => Promise<ForwardInquiry[]>;
  save: (id: string, update: ForwardUpdate) => Promise<void>;
  send: (inquiry: ForwardInquiry, config: SitequoteConfig) => Promise<SendResult>;
  now: () => Date;
};

export type ForwardSummary = { due: number; sent: number; retried: number; failed: number };

const COUNT_BY_STATUS = { sent: "sent", pending: "retried", failed: "failed" } as const;

/**
 * Claims due inquiries (one by id, or the oldest `limit`), sends them in parallel and stores
 * what comes next. Never rejects: it runs inside after() and the cron route. A row whose state
 * could not be saved is not counted; its claim expires in 2 minutes and it is sent again
 * (sitequote's Idempotency-Key keeps that harmless).
 */
export async function forwardInquiries(
  deps: ForwardDeps,
  opts: { id?: string; limit: number; config: SitequoteConfig | null },
): Promise<ForwardSummary> {
  const summary: ForwardSummary = { due: 0, sent: 0, retried: 0, failed: 0 };
  const { config } = opts;
  if (!config) return summary;

  let rows: ForwardInquiry[];
  try {
    rows = await deps.claim({ ...(opts.id ? { id: opts.id } : {}), limit: opts.limit });
  } catch (err) {
    log.error("sitequote claim failed", { err });
    return summary;
  }
  summary.due = rows.length;

  await Promise.all(
    rows.map(async (row) => {
      const update = nextForwardState(await deps.send(row, config), row.forward_attempts, deps.now());
      try {
        await deps.save(row.id, update);
        summary[COUNT_BY_STATUS[update.forward_status]] += 1;
      } catch (err) {
        log.error("sitequote delivery state not saved", { inquiryId: row.id, status: update.forward_status, err });
      }
    }),
  );
  return summary;
}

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

/** Claims due inquiries (one by id, or the oldest `limit`). Never rejects; nothing without config. */
export async function claimDue(
  deps: Pick<ForwardDeps, "claim">,
  opts: { id?: string; limit: number; config: SitequoteConfig | null },
): Promise<ForwardInquiry[]> {
  if (!opts.config) return [];
  try {
    return await deps.claim({ ...(opts.id ? { id: opts.id } : {}), limit: opts.limit });
  } catch (err) {
    log.error("sitequote claim failed", { err });
    return [];
  }
}

/**
 * Sends claimed inquiries in parallel and stores what comes next. Never rejects. A row whose
 * state could not be saved is not counted; its claim expires in 2 minutes and it is sent again
 * (sitequote's Idempotency-Key keeps that harmless).
 */
export async function deliverClaimed(
  deps: Omit<ForwardDeps, "claim">,
  rows: ForwardInquiry[],
  config: SitequoteConfig,
): Promise<ForwardSummary> {
  const summary: ForwardSummary = { due: rows.length, sent: 0, retried: 0, failed: 0 };
  await Promise.all(
    rows.map(async (row) => {
      let result: SendResult;
      try {
        result = await deps.send(row, config);
      } catch (err) {
        // sendToSitequote never throws; this guards a future change so the row is still retried.
        log.error("sitequote send threw", { inquiryId: row.id, err });
        result = { kind: "network" };
      }
      const update = nextForwardState(result, row.forward_attempts, deps.now());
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

/** Claim, then deliver: the inquiry route runs this whole inside after(). Never rejects. */
export async function forwardInquiries(
  deps: ForwardDeps,
  opts: { id?: string; limit: number; config: SitequoteConfig | null },
): Promise<ForwardSummary> {
  const rows = await claimDue(deps, opts);
  if (!opts.config || rows.length === 0) return { due: 0, sent: 0, retried: 0, failed: 0 };
  return deliverClaimed(deps, rows, opts.config);
}

import "server-only";
import { requireAdmin } from "@/lib/auth/admin";
import { randomUUID } from "node:crypto";
import { log } from "@/lib/log";
import { fail, request, VisitApiError } from "@/lib/visit/api";
import type { AdminNotification, NotificationSummary } from "@/lib/admin/notifications";

export type { AdminNotification, NotificationSummary };

export type AdminBooking = {
  id: number;
  slotId: number;
  customerName: string;
  phone: string;
  address: string;
  memo: string | null;
  status: "confirmed" | "cancelled";
  createdAt: string;
  cancelledAt: string | null;
  source: "public" | "seed";
  startsAt: string;
  endsAt: string;
  cancelledBy: string | null;
  notification: AdminNotification | null;
};

export type AdminSlot = {
  id: number;
  startsAt: string;
  endsAt: string;
  source: "admin" | "demo";
  booking: { id: number; status: "confirmed" | "cancelled" } | null;
};

/** A sleeping free Render instance takes about a minute to wake. */
const TIMEOUT_MS = 75_000;

export function visitApiUrl(): string | null {
  const clean = (v: string | undefined) => (v ?? "").trim().replace(/\/+$/, "");
  return clean(process.env.VISIT_API_URL) || clean(process.env.NEXT_PUBLIC_VISIT_API_URL) || null;
}

export function createVisitAdmin(baseUrl: string, token: string) {
  /**
   * One API call with its own X-Request-Id (visit-booking-api keeps it and logs it), so a failure seen here
   * can be found in the Render logs. Failures are logged (4xx warn, 5xx/network error) and carry the id.
   */
  const call = async <T>(path: string, init: RequestInit, parse: (res: Response) => Promise<T>): Promise<T> => {
    const requestId = `jy-${randomUUID()}`;
    const headers = { ...(init.body ? { "Content-Type": "application/json" } : {}), Authorization: `Bearer ${token}`, "X-Request-Id": requestId };
    const started = Date.now();
    try {
      const res = await request(`${baseUrl}${path}`, { ...init, headers }, TIMEOUT_MS);
      if (!res.ok) return await fail(res);
      return await parse(res);
    } catch (err) {
      if (err instanceof VisitApiError) {
        err.requestId = requestId;
        const fields = { requestId, method: init.method ?? "GET", path: path.split("?")[0], status: err.status, code: err.code, durationMs: Date.now() - started };
        if (err.status >= 400 && err.status < 500) log.warn("visit api call failed", fields);
        else log.error("visit api call failed", fields);
      }
      throw err;
    }
  };
  const asJson = <T>(res: Response) => res.json() as Promise<T>;

  return {
    async listBookings(p: { status?: "confirmed" | "cancelled"; cursor?: string }): Promise<{ items: AdminBooking[]; nextCursor: string | null }> {
      const qs = new URLSearchParams();
      if (p.status) qs.set("status", p.status);
      if (p.cursor) qs.set("cursor", p.cursor);
      return call(`/admin/bookings${qs.size ? `?${qs}` : ""}`, {}, asJson<{ items: AdminBooking[]; nextCursor: string | null }>);
    },
    async cancelBooking(id: number): Promise<AdminBooking> {
      return call(`/admin/bookings/${id}/cancel`, { method: "POST" }, asJson<AdminBooking>);
    },
    async listSlots(): Promise<AdminSlot[]> {
      return (await call("/admin/slots", {}, asJson<{ items: AdminSlot[] }>)).items;
    },
    async addSlots(slots: { startsAt: string; endsAt: string }[]): Promise<{ created: number }> {
      return call("/admin/slots", { method: "POST", body: JSON.stringify({ slots }) }, asJson<{ created: number }>);
    },
    async deleteSlot(id: number): Promise<void> {
      await call(`/admin/slots/${id}`, { method: "DELETE" }, async () => undefined);
    },
    async notificationSummary(): Promise<NotificationSummary> {
      return call("/admin/notifications/summary", {}, asJson<NotificationSummary>);
    },
  };
}

/**
 * Admin gate + Supabase access token. null ONLY when no API URL is configured.
 * A session without an access_token throws VisitApiError(401) so callers show the relogin notice.
 */
export async function getVisitAdmin(): Promise<ReturnType<typeof createVisitAdmin> | null> {
  const { supabase } = await requireAdmin();
  const baseUrl = visitApiUrl();
  if (!baseUrl) return null;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new VisitApiError(401, "UNAUTHORIZED", "로그인이 필요합니다.");
  return createVisitAdmin(baseUrl, token);
}

export function adminVisitMessage(err: unknown): { kind: "relogin" | "retry" | "message"; text: string } {
  if (err instanceof VisitApiError) {
    if (err.status === 401 || err.status === 403) return { kind: "relogin", text: "로그인이 만료되었습니다. 다시 로그인해 주세요." };
    if (err.status === 404 && err.code === "BOOKING_NOT_FOUND") return { kind: "message", text: "없는 예약입니다." };
    if (err.status !== 0 && err.status < 500) return { kind: "message", text: err.message };
  }
  return { kind: "retry", text: "예약 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요." };
}

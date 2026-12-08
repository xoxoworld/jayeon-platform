import "server-only";
import { requireAdmin } from "@/lib/auth/admin";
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
  const call = (path: string, init: RequestInit = {}) =>
    request(
      `${baseUrl}${path}`,
      { ...init, headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), Authorization: `Bearer ${token}` } },
      TIMEOUT_MS,
    );

  return {
    async listBookings(p: { status?: "confirmed" | "cancelled"; cursor?: string }): Promise<{ items: AdminBooking[]; nextCursor: string | null }> {
      const qs = new URLSearchParams();
      if (p.status) qs.set("status", p.status);
      if (p.cursor) qs.set("cursor", p.cursor);
      const res = await call(`/admin/bookings${qs.size ? `?${qs}` : ""}`);
      if (!res.ok) return fail(res);
      return (await res.json()) as { items: AdminBooking[]; nextCursor: string | null };
    },
    async cancelBooking(id: number): Promise<AdminBooking> {
      const res = await call(`/admin/bookings/${id}/cancel`, { method: "POST" });
      if (!res.ok) return fail(res);
      return (await res.json()) as AdminBooking;
    },
    async listSlots(): Promise<AdminSlot[]> {
      const res = await call("/admin/slots");
      if (!res.ok) return fail(res);
      return ((await res.json()) as { items: AdminSlot[] }).items;
    },
    async addSlots(slots: { startsAt: string; endsAt: string }[]): Promise<{ created: number }> {
      const res = await call("/admin/slots", { method: "POST", body: JSON.stringify({ slots }) });
      if (!res.ok) return fail(res);
      return (await res.json()) as { created: number };
    },
    async deleteSlot(id: number): Promise<void> {
      const res = await call(`/admin/slots/${id}`, { method: "DELETE" });
      if (!res.ok) return fail(res);
    },
    async notificationSummary(): Promise<NotificationSummary> {
      const res = await call("/admin/notifications/summary");
      if (!res.ok) return fail(res);
      return (await res.json()) as NotificationSummary;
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

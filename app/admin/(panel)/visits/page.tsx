import type { Metadata } from "next";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth/admin";
import { adminVisitMessage, getVisitAdmin, type AdminBooking, type NotificationSummary as Summary } from "@/lib/admin/visits";
import { VisitApiNotice } from "@/components/admin/VisitApiNotice";
import { NotificationSummary } from "@/components/admin/NotificationSummary";
import { VisitBookingTable } from "@/components/admin/VisitBookingTable";

export const maxDuration = 90; // the visit API may be waking up (Render cold start, up to ~1 min)

export const metadata: Metadata = { title: "방문 예약" };

type Status = AdminBooking["status"];
const FILTERS: { status?: Status; label: string }[] = [
  { label: "전체" },
  { status: "confirmed", label: "확정" },
  { status: "cancelled", label: "취소됨" },
];

function listHref(status?: Status, cursor?: string) {
  const sp = new URLSearchParams();
  if (status) sp.set("status", status);
  if (cursor) sp.set("cursor", cursor);
  return sp.size ? `/admin/visits?${sp}` : "/admin/visits";
}

export default async function VisitsPage(props: PageProps<"/admin/visits">) {
  const { profile } = await requireAdmin();
  const sp = await props.searchParams;
  const status = FILTERS.find((f) => f.status && f.status === sp.status)?.status;
  const cursor = typeof sp.cursor === "string" && sp.cursor.length <= 200 ? sp.cursor : undefined;

  return (
    <>
      <h1 className="admin-title">방문 예약</h1>
      <nav className="admin-tabs" aria-label="예약 화면">
        <Link href="/admin/visits" aria-current="page">
          예약 목록
        </Link>
        <Link href="/admin/visits/slots">시간 관리</Link>
      </nav>
      <nav className="admin-tabs" aria-label="예약 상태">
        {FILTERS.map((f) => (
          <Link key={f.label} href={listHref(f.status)} aria-current={f.status === status ? "page" : undefined}>
            {f.label}
          </Link>
        ))}
      </nav>
      {profile.role === "demo" && (
        <p className="admin-note" role="note">
          데모 계정은 시드 예약만 보입니다. 매일 04:00에 초기화됩니다 · 알림 상태는 예시입니다
        </p>
      )}
      {/* Its own Suspense and try/catch: a failing summary hides only itself, never the list. */}
      <Suspense>
        <TodaySummary />
      </Suspense>
      {/* The API may be asleep (Render free plan wakes in about a minute): stream the list in. */}
      <Suspense key={`${status}:${cursor}`} fallback={<p className="admin-loading">예약 서버를 깨우는 중입니다 (최대 1분)</p>}>
        <BookingList status={status} cursor={cursor} />
      </Suspense>
    </>
  );
}

async function loadSummary(): Promise<Summary | null> {
  try {
    const api = await getVisitAdmin();
    return api ? await api.notificationSummary() : null;
  } catch (err) {
    unstable_rethrow(err);
    return null; // a failing summary only hides itself
  }
}

async function TodaySummary() {
  const summary = await loadSummary();
  return summary ? <NotificationSummary summary={summary} /> : null;
}

type Loaded =
  | { page: { items: AdminBooking[]; nextCursor: string | null } }
  | { notConfigured: true }
  | { error: ReturnType<typeof adminVisitMessage> };

async function loadBookings(status?: Status, cursor?: string): Promise<Loaded> {
  try {
    const api = await getVisitAdmin();
    if (!api) return { notConfigured: true };
    return { page: await api.listBookings({ status, cursor }) };
  } catch (err) {
    unstable_rethrow(err);
    return { error: adminVisitMessage(err) };
  }
}

async function BookingList({ status, cursor }: { status?: Status; cursor?: string }) {
  const loaded = await loadBookings(status, cursor);
  if ("notConfigured" in loaded) return <p className="admin-empty">방문 예약 API가 설정되지 않았습니다</p>;
  if ("error" in loaded) return <VisitApiNotice kind={loaded.error.kind} text={loaded.error.text} />;
  const { page } = loaded;

  return (
    <>
      {page.items.length ? (
        <VisitBookingTable rows={page.items} />
      ) : (
        <p className="admin-empty">조건에 맞는 예약이 없습니다.</p>
      )}
      {(cursor || page.nextCursor) && (
        <nav className="admin-pager" aria-label="페이지">
          {cursor && <Link href={listHref(status)}>처음으로</Link>}
          {page.nextCursor && <Link href={listHref(status, page.nextCursor)}>더 보기</Link>}
        </nav>
      )}
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth/admin";
import { slotDateWindow } from "@/lib/admin/slotInput";
import { adminVisitMessage, getVisitAdmin, type AdminSlot } from "@/lib/admin/visits";
import { AddSlotForm } from "@/components/admin/AddSlotForm";
import { SlotGrid } from "@/components/admin/SlotGrid";
import { VisitApiNotice } from "@/components/admin/VisitApiNotice";

export const maxDuration = 90; // the visit API may be waking up (Render cold start, up to ~1 min)

export const metadata: Metadata = { title: "예약 가능 시간" };

export default async function SlotsPage() {
  const { profile } = await requireAdmin();
  const { min, max } = slotDateWindow(new Date());
  return (
    <>
      <h1 className="admin-title">예약 가능 시간 (앞으로 14일)</h1>
      <nav className="admin-tabs" aria-label="예약 화면">
        <Link href="/admin/visits">예약 목록</Link>
        <Link href="/admin/visits/slots" aria-current="page">
          시간 관리
        </Link>
      </nav>
      {profile.role === "demo" && (
        <p className="admin-note" role="note">
          데모 계정은 직접 추가한 시간만 삭제할 수 있고, 최대 20개까지 추가할 수 있습니다.
        </p>
      )}
      <AddSlotForm min={min} max={max} />
      <Suspense fallback={<p className="admin-loading">예약 서버를 깨우는 중입니다 (최대 1분)</p>}>
        <Slots role={profile.role} />
      </Suspense>
    </>
  );
}

type Loaded = { slots: AdminSlot[] } | { notConfigured: true } | { error: ReturnType<typeof adminVisitMessage> };

async function loadSlots(): Promise<Loaded> {
  try {
    const api = await getVisitAdmin();
    if (!api) return { notConfigured: true };
    return { slots: await api.listSlots() };
  } catch (err) {
    unstable_rethrow(err);
    return { error: adminVisitMessage(err) };
  }
}

async function Slots({ role }: { role: "owner" | "staff" | "demo" }) {
  const loaded = await loadSlots();
  if ("notConfigured" in loaded) return <p className="admin-empty">방문 예약 API가 설정되지 않았습니다</p>;
  if ("error" in loaded) return <VisitApiNotice kind={loaded.error.kind} text={loaded.error.text} />;
  return <SlotGrid slots={loaded.slots} role={role} />;
}

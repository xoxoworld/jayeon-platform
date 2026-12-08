import { formatKstDay, formatKstTime } from "@/lib/admin/format";
import type { AdminSlot } from "@/lib/admin/visits";
import { DeleteSlotButton } from "@/components/admin/DeleteSlotButton";

type Role = "owner" | "staff" | "demo";

/** Empty slots only; the demo account may touch just its own (source "demo") ones. The API decides anyway. */
function canDelete(slot: AdminSlot, role: Role) {
  return !slot.booking && (role !== "demo" || slot.source === "demo");
}

function stateLabel(slot: AdminSlot) {
  if (!slot.booking) return "비어 있음";
  return slot.booking.status === "confirmed" ? "예약됨" : "취소 이력";
}

/** Slots grouped by KST date (the list arrives sorted by start time). */
export function SlotGrid({ slots, role }: { slots: AdminSlot[]; role: Role }) {
  const days = new Map<string, AdminSlot[]>();
  for (const slot of slots) {
    const day = formatKstDay(slot.startsAt);
    days.set(day, [...(days.get(day) ?? []), slot]);
  }
  if (!days.size) return <p className="admin-empty">등록된 예약 가능 시간이 없습니다.</p>;

  return (
    <div className="admin-slot-days">
      {[...days].map(([day, items]) => (
        <section key={day} className="admin-slot-day" aria-label={day}>
          <h2>{day}</h2>
          <ul>
            {items.map((slot) => (
              <li key={slot.id} className="admin-slot">
                <strong>
                  {formatKstTime(slot.startsAt)}–{formatKstTime(slot.endsAt)}
                </strong>
                <span className={`admin-status ${slot.booking ? "admin-status--confirmed" : "admin-status--cancelled"}`}>
                  {stateLabel(slot)}
                </span>
                {canDelete(slot, role) && <DeleteSlotButton id={slot.id} />}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

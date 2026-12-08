import type { AdminBooking } from "@/lib/admin/visits";
import { formatKstShort, formatKstVisit } from "@/lib/admin/format";
import { NotificationBadge } from "./NotificationBadge";
import { CancelVisitButton } from "./CancelVisitButton";

const STATUS_LABEL = { confirmed: "확정", cancelled: "취소됨" } as const;

export function VisitBookingTable({ rows }: { rows: AdminBooking[] }) {
  return (
    <table className="admin-table">
      <thead>
        <tr>
          <th scope="col">번호</th>
          <th scope="col">방문 일시</th>
          <th scope="col">성함</th>
          <th scope="col">연락처</th>
          <th scope="col">주소</th>
          <th scope="col">메모</th>
          <th scope="col">상태</th>
          <th scope="col">알림</th>
          <th scope="col">
            <span className="sr-only">취소</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((b) => (
          <tr key={b.id}>
            <td>#{b.id}</td>
            <td>{formatKstVisit(b.startsAt)}</td>
            <td>{b.customerName}</td>
            <td>{b.phone}</td>
            <td>{b.address}</td>
            <td>{b.memo ?? "-"}</td>
            <td>
              <span className={`admin-status admin-status--${b.status}`}>{STATUS_LABEL[b.status]}</span>
              {b.cancelledAt && <small className="admin-table__sub">{formatKstShort(b.cancelledAt)}</small>}
            </td>
            <td>
              <NotificationBadge notification={b.notification} />
            </td>
            <td>{b.status === "confirmed" && <CancelVisitButton id={b.id} />}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

import Link from "next/link";
import { forwardLabel } from "@/lib/admin/forward";
import type { InquiryRow } from "@/lib/admin/inquiries";
import { formatKst } from "@/lib/admin/format";
import { categoryLabel } from "@/lib/inquiries/constants";
import { StatusBadge } from "./StatusBadge";

export function InquiryTable({ rows, compact = false }: { rows: InquiryRow[]; compact?: boolean }) {
  return (
    <table className="admin-table">
      <thead>
        <tr>
          <th scope="col">접수일</th>
          <th scope="col">성함</th>
          {!compact && <th scope="col">연락처</th>}
          <th scope="col">분야</th>
          {!compact && <th scope="col">지역</th>}
          <th scope="col">상태</th>
          {!compact && <th scope="col">sitequote</th>}
          {!compact && <th scope="col">담당자</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td>{formatKst(r.created_at)}</td>
            <td>
              <Link href={`/admin/inquiries/${r.id}`} className="admin-table__link">
                {r.name}
              </Link>
            </td>
            {!compact && <td>{r.phone}</td>}
            <td>{categoryLabel(r.category)}</td>
            {!compact && <td>{r.area ?? "-"}</td>}
            <td>
              <StatusBadge status={r.status} />
            </td>
            {!compact && <td>{forwardLabel(r) ?? "-"}</td>}
            {!compact && <td>{r.assignee?.name ?? "-"}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

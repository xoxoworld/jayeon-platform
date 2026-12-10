import Link from "next/link";
import type { AdminWork } from "@/lib/admin/works";
import { STATUS_LABEL } from "@/lib/portfolio/format";

function visibility(w: AdminWork) {
  if (w.isDemo || !w.isPublished) return w.isDemo ? "데모 전용" : "비공개";
  return "공개";
}

export function WorkTable({ works }: { works: AdminWork[] }) {
  return (
    <table className="admin-table">
      <thead>
        <tr>
          <th scope="col">썸네일</th>
          <th scope="col">제목</th>
          <th scope="col">분야</th>
          <th scope="col">상태</th>
          <th scope="col">지역</th>
          <th scope="col">대표</th>
          <th scope="col">공개</th>
          <th scope="col">순서</th>
        </tr>
      </thead>
      <tbody>
        {works.map((w) => (
          <tr key={w.id}>
            <td>
              {w.thumbUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- signed/remote URLs, admin only
                <img src={w.thumbUrl} alt="" className="admin-thumb" width={64} height={48} />
              ) : (
                <span className="admin-thumb admin-thumb--empty" aria-hidden="true" />
              )}
            </td>
            <td>
              <Link href={`/admin/works/${w.id}`} className="admin-table__link">
                {w.title ?? "(제목 없음)"}
              </Link>
            </td>
            <td>{w.categoryLabel}</td>
            <td>{STATUS_LABEL[w.status]}</td>
            <td>{w.regionName ?? "-"}</td>
            <td>
              {w.isFeatured ? (
                <span role="img" aria-label="대표 실적">
                  ★
                </span>
              ) : null}
            </td>
            <td>{visibility(w)}</td>
            <td>{w.sortOrder}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

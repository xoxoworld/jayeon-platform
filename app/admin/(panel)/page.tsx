import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { getDashboard } from "@/lib/admin/inquiries";
import { INQUIRY_STATUSES } from "@/lib/inquiries/constants";
import { InquiryTable } from "@/components/admin/InquiryTable";

export const metadata: Metadata = { title: "대시보드" };

export default async function DashboardPage() {
  const { supabase } = await requireAdmin();
  const { counts, daily, recent } = await getDashboard(supabase);
  const max = Math.max(1, ...daily.map((d) => d.count));
  const total7 = daily.reduce((n, d) => n + d.count, 0);

  return (
    <>
      <h1 className="admin-title">대시보드</h1>
      <ul className="admin-cards">
        {INQUIRY_STATUSES.map((s) => (
          <li key={s.code}>
            <Link href={`/admin/inquiries?status=${s.code}`} className={`admin-card admin-card--${s.code}`}>
              <span className="admin-card__label">{s.label}</span>
              <strong className="admin-card__value" data-testid={`count-${s.code}`}>
                {counts[s.code]}
              </strong>
            </Link>
          </li>
        ))}
      </ul>

      <section className="admin-panel" aria-labelledby="daily-title">
        <h2 id="daily-title" className="admin-panel__title">
          최근 7일 접수 <small>총 {total7}건</small>
        </h2>
        <ol className="admin-bars">
          {daily.map((d) => (
            <li key={d.date} className="admin-bars__item">
              <span className="admin-bars__bar" style={{ height: `${(d.count / max) * 100}%` }} />
              <span className="admin-bars__count">{d.count}</span>
              <span className="admin-bars__date">{d.date.slice(5).replace("-", ".")}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="admin-panel" aria-labelledby="recent-title">
        <h2 id="recent-title" className="admin-panel__title">
          최근 문의 <Link href="/admin/inquiries">전체 보기</Link>
        </h2>
        {recent.length ? <InquiryTable rows={recent} compact /> : <p className="admin-empty">문의가 없습니다.</p>}
      </section>
    </>
  );
}

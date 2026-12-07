import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { listInquiries, parseListParams, type ListParams } from "@/lib/admin/inquiries";
import { INQUIRY_CATEGORIES, INQUIRY_STATUSES } from "@/lib/inquiries/constants";
import { InquiryTable } from "@/components/admin/InquiryTable";

export const metadata: Metadata = { title: "문의" };

function pageHref(params: ListParams, page: number) {
  const sp = new URLSearchParams();
  if (params.status) sp.set("status", params.status);
  if (params.category) sp.set("category", params.category);
  if (params.q) sp.set("q", params.q);
  sp.set("page", String(page));
  return `/admin/inquiries?${sp}`;
}

export default async function InquiriesPage(props: PageProps<"/admin/inquiries">) {
  const { supabase } = await requireAdmin();
  const params = parseListParams(await props.searchParams);
  const { rows, total, page, pageCount } = await listInquiries(supabase, params);

  return (
    <>
      <h1 className="admin-title">문의</h1>
      <form method="get" className="admin-filters" role="search">
        <label>
          <span>상태</span>
          <select name="status" defaultValue={params.status ?? ""}>
            <option value="">전체</option>
            {INQUIRY_STATUSES.map((s) => (
              <option key={s.code} value={s.code}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>분야</span>
          <select name="category" defaultValue={params.category ?? ""}>
            <option value="">전체</option>
            {INQUIRY_CATEGORIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="admin-filters__q">
          <span>검색</span>
          <input type="search" name="q" defaultValue={params.q} placeholder="성함 · 내용" maxLength={50} />
        </label>
        <button type="submit" className="admin-btn admin-btn--primary">
          조회
        </button>
      </form>

      <p className="admin-count">총 {total}건</p>
      {rows.length ? <InquiryTable rows={rows} /> : <p className="admin-empty">조건에 맞는 문의가 없습니다.</p>}

      {pageCount > 1 && (
        <nav className="admin-pager" aria-label="페이지">
          {page > 1 ? <Link href={pageHref(params, page - 1)}>이전</Link> : <span aria-disabled="true">이전</span>}
          <span aria-current="page">
            {page} / {pageCount}
          </span>
          {page < pageCount ? (
            <Link href={pageHref(params, page + 1)}>다음</Link>
          ) : (
            <span aria-disabled="true">다음</span>
          )}
        </nav>
      )}
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { getCategories } from "@/lib/data";
import { listAdminWorks } from "@/lib/admin/works";
import { WorkTable } from "@/components/admin/WorkTable";

export const metadata: Metadata = { title: "시공실적" };

export default async function WorksPage(props: PageProps<"/admin/works">) {
  const { supabase, profile } = await requireAdmin();
  const sp = await props.searchParams;
  const categories = await getCategories();
  const cat = typeof sp.cat === "string" && categories.some((c) => c.slug === sp.cat) ? sp.cat : undefined;
  const works = await listAdminWorks(supabase, { category: cat });

  return (
    <>
      <h1 className="admin-title">시공실적</h1>
      {profile.role === "demo" && (
        <p className="admin-note" role="note">
          데모 계정의 실적과 사진은 공개 사이트에 나가지 않고 매일 03:00(KST)에 지워집니다.
        </p>
      )}
      <nav className="admin-tabs" aria-label="분야">
        <Link href="/admin/works" aria-current={cat ? undefined : "page"}>
          전체
        </Link>
        {categories.map((c) => (
          <Link key={c.slug} href={`/admin/works?cat=${c.slug}`} aria-current={c.slug === cat ? "page" : undefined}>
            {c.label}
          </Link>
        ))}
      </nav>
      <p className="admin-back">
        <Link href="/admin/works/new" className="admin-btn admin-btn--primary">
          새 실적
        </Link>
      </p>
      {works.length ? <WorkTable works={works} /> : <p className="admin-empty">등록된 실적이 없습니다.</p>}
    </>
  );
}

import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { signOut } from "@/app/admin/(panel)/actions";

const ROLE_LABEL = { owner: "대표", staff: "직원", demo: "데모" } as const;

export async function AdminHeader() {
  const { profile } = await requireAdmin();
  return (
    <>
      {profile.role === "demo" && (
        <p className="admin-banner" role="note">
          데모 계정 · 매일 03:00에 초기화됩니다
        </p>
      )}
      <header className="admin-header">
        <Link href="/admin" className="admin-header__logo">
          자연건축 관리자
        </Link>
        <nav className="admin-header__nav" aria-label="관리자 메뉴">
          <Link href="/admin">대시보드</Link>
          <Link href="/admin/inquiries">문의</Link>
          <Link href="/admin/works">시공실적</Link>
          <Link href="/admin/visits">방문 예약</Link>
          <Link href="/admin/faqs">FAQ</Link>
          <Link href="/admin/settings">사이트 설정</Link>
        </nav>
        <div className="admin-header__user">
          <span>
            {profile.name} ({ROLE_LABEL[profile.role]})
          </span>
          <form action={signOut}>
            <button type="submit" className="admin-btn">
              로그아웃
            </button>
          </form>
        </div>
      </header>
    </>
  );
}

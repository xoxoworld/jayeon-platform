import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";
import { listAdminStats } from "@/lib/admin/content";
import { DemoContentNotice } from "@/components/admin/DemoContentNotice";
import { SiteStatsForm } from "@/components/admin/SiteStatsForm";

export const metadata: Metadata = { title: "사이트 설정" };

export default async function SettingsPage() {
  const { supabase, profile } = await requireAdmin();
  const stats = await listAdminStats(supabase);
  return (
    <>
      <h1 className="admin-title">사이트 설정 · 메인 숫자</h1>
      {profile.role === "demo" && <DemoContentNotice />}
      {stats.length ? <SiteStatsForm stats={stats} /> : <p className="admin-empty">설정할 숫자가 없습니다.</p>}
    </>
  );
}

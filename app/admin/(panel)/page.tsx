import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";

export const metadata: Metadata = { title: "대시보드" };

export default async function DashboardPage() {
  await requireAdmin();
  return <h1 className="admin-title">대시보드</h1>;
}

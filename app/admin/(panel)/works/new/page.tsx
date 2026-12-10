import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { getCategories, getRegions } from "@/lib/data";
import { WorkForm } from "@/components/admin/WorkForm";
import { createWork } from "../actions";

export const metadata: Metadata = { title: "새 실적" };

export default async function NewWorkPage() {
  await requireAdmin();
  const [categories, regions] = await Promise.all([getCategories(), getRegions()]);
  return (
    <>
      <p className="admin-back">
        <Link href="/admin/works">← 시공실적</Link>
      </p>
      <h1 className="admin-title">새 실적</h1>
      <WorkForm categories={categories} regions={regions} action={createWork} />
      <p className="admin-empty">실적을 저장하면 사진을 올릴 수 있습니다.</p>
    </>
  );
}

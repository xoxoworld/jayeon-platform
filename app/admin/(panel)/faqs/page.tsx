import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";
import { listAdminFaqs } from "@/lib/admin/content";
import { DemoContentNotice } from "@/components/admin/DemoContentNotice";
import { FaqTable } from "@/components/admin/FaqTable";

export const metadata: Metadata = { title: "FAQ" };

export default async function FaqsPage() {
  const { supabase, profile } = await requireAdmin();
  const faqs = await listAdminFaqs(supabase);
  return (
    <>
      <h1 className="admin-title">FAQ</h1>
      {profile.role === "demo" && <DemoContentNotice />}
      <FaqTable faqs={faqs} />
    </>
  );
}

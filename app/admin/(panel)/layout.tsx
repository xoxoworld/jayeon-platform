import { Suspense } from "react";
import { AdminHeader } from "@/components/admin/AdminHeader";

/** Signed-in admin shell. Each page still calls requireAdmin() itself (layouts don't re-run on navigation). */
export default function PanelLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <Suspense fallback={<div className="admin-header admin-header--placeholder" />}>
        <AdminHeader />
      </Suspense>
      <div className="admin-main">{children}</div>
    </>
  );
}

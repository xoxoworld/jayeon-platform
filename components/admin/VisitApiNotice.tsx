"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { signOut } from "@/app/admin/(panel)/actions";

/** Visit API failure: relogin → logout button, retry → reload the current address, message → text only. */
export function VisitApiNotice({ kind, text }: { kind: "relogin" | "retry" | "message"; text: string }) {
  const pathname = usePathname();
  const query = useSearchParams().toString();

  return (
    <div className="admin-alert admin-notice" role="alert">
      <p>{text}</p>
      {kind === "relogin" && (
        <form action={signOut}>
          <button type="submit" className="admin-btn">
            로그아웃
          </button>
        </form>
      )}
      {kind === "retry" && (
        // A full load, not a client navigation: the router could reuse the failed render.
        <a href={query ? `${pathname}?${query}` : pathname} className="admin-btn">
          다시 시도
        </a>
      )}
    </div>
  );
}

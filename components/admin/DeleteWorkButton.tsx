"use client";

import { useState, useTransition } from "react";
import { deleteWork } from "@/app/admin/(panel)/works/actions";

/** Two clicks to delete (no browser confirm dialog): [삭제] arms it, [정말 삭제] sends it. */
export function DeleteWorkButton({ id }: { id: number }) {
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onClick() {
    if (!armed) {
      setArmed(true);
      setError(null);
      return;
    }
    startTransition(async () => {
      const result = await deleteWork(id, new FormData());
      setArmed(false);
      if (result && !result.ok) setError(result.message);
    });
  }

  return (
    <div className="admin-cancel">
      <button
        type="button"
        className={armed ? "admin-btn admin-btn--danger" : "admin-btn"}
        onClick={onClick}
        onBlur={() => !pending && setArmed(false)}
        disabled={pending}
      >
        {pending ? "삭제 중…" : armed ? "정말 삭제" : "실적 삭제"}
      </button>
      {error && (
        <p className="admin-cancel__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

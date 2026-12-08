"use client";

import { useState, useTransition } from "react";
import { cancelVisit } from "@/app/admin/(panel)/visits/actions";

/** Two clicks to cancel (no browser confirm dialog): [취소] arms it, [정말 취소] sends it. */
export function CancelVisitButton({ id }: { id: number }) {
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
      const result = await cancelVisit(id);
      setArmed(false);
      if (!result.ok) setError(result.message);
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
        {pending ? "취소 중…" : armed ? "정말 취소" : "취소"}
      </button>
      {error && (
        <p className="admin-cancel__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

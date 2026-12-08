"use client";

import { useActionState } from "react";
import { addSlot, type AddSlotState } from "@/app/admin/(panel)/visits/actions";

/** One slot at a time: KST date, start time, length. Errors show the API's own message. */
export function AddSlotForm() {
  const [state, action, pending] = useActionState<AddSlotState, FormData>(addSlot, null);
  return (
    <form action={action} className="admin-filters admin-slot-form">
      <label>
        날짜
        <input type="date" name="date" required />
      </label>
      <label>
        시작 시각
        <input type="time" name="time" step={1800} required />
      </label>
      <label>
        길이
        <select name="minutes" defaultValue="60">
          <option value="30">30분</option>
          <option value="60">1시간</option>
          <option value="90">1시간 30분</option>
          <option value="120">2시간</option>
        </select>
      </label>
      <button type="submit" className="admin-btn admin-btn--primary" disabled={pending}>
        {pending ? "추가 중…" : "추가"}
      </button>
      {state && (
        <p className={state.ok ? "admin-slot-form__ok" : "admin-alert"} role={state.ok ? "status" : "alert"}>
          {state.message}
        </p>
      )}
    </form>
  );
}

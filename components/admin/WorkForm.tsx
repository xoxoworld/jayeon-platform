"use client";

import { useActionState, useState } from "react";
import type { WorkFormState } from "@/app/admin/(panel)/works/actions";
import type { AdminWork } from "@/lib/admin/works";

type Props = {
  categories: { slug: string; label: string }[];
  work?: AdminWork;
  action: (prev: WorkFormState, formData: FormData) => Promise<WorkFormState>;
};

export function WorkForm({ categories, work, action }: Props) {
  // The form reset leaves a controlled checkbox unchecked in the DOM; remounting it re-applies state.
  const [round, setRound] = useState(0);
  const [state, formAction, pending] = useActionState<WorkFormState, FormData>(async (prev, fd) => {
    const result = await action(prev, fd);
    setRound((n) => n + 1);
    return result;
  }, null);
  // Controlled: React 19 resets uncontrolled fields after every form action, errors included.
  const [v, setV] = useState({
    title: work?.title ?? "",
    category_slug: work?.categorySlug ?? categories[0]?.slug ?? "",
    location: work?.location ?? "",
    completed_on: work?.completedOn ?? "",
    sort_order: String(work?.sortOrder ?? 0),
    is_published: work?.isPublished ?? false,
  });
  const bind = (k: "title" | "category_slug" | "location" | "completed_on" | "sort_order") => ({
    name: k,
    value: v[k],
    onChange: (e: { target: { value: string } }) => setV((p) => ({ ...p, [k]: e.target.value })),
  });
  const fields = state && !state.ok ? (state.fields ?? {}) : {};
  const err = (name: string) =>
    fields[name] ? (
      <span className="admin-field__error" role="alert">
        {fields[name]}
      </span>
    ) : null;

  return (
    <form action={formAction} className="admin-work-form">
      <label className="admin-field">
        <span>제목</span>
        <input {...bind("title")} maxLength={80} required />
        {err("title")}
      </label>
      <label className="admin-field">
        <span>분야</span>
        <select {...bind("category_slug")}>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.label}
            </option>
          ))}
        </select>
        {err("category_slug")}
      </label>
      <label className="admin-field">
        <span>위치</span>
        <input {...bind("location")} maxLength={80} />
        {err("location")}
      </label>
      <label className="admin-field">
        <span>완료일</span>
        <input {...bind("completed_on")} placeholder="YYYY-MM-DD" />
        {err("completed_on")}
      </label>
      <label className="admin-field">
        <span>순서</span>
        <input {...bind("sort_order")} type="number" min={0} max={9999} />
        {err("sort_order")}
      </label>
      <label className="admin-field admin-field--check">
        <input
          key={round}
          type="checkbox"
          name="is_published"
          checked={v.is_published}
          onChange={(e) => setV((p) => ({ ...p, is_published: e.target.checked }))}
        />
        <span>공개</span>
      </label>
      <div className="admin-controls__row">
        <button type="submit" className="admin-btn admin-btn--primary" disabled={pending}>
          저장
        </button>
        {state?.ok && (
          <span className="admin-alert admin-alert--ok" role="status">
            저장됨
          </span>
        )}
      </div>
      {state && !state.ok && (
        <p className="admin-alert" role="alert">
          {state.message}
        </p>
      )}
    </form>
  );
}

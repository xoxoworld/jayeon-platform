"use client";

import { useActionState } from "react";
import type { WorkFormState } from "@/app/admin/(panel)/works/actions";
import type { AdminWork } from "@/lib/admin/works";

type Props = {
  categories: { slug: string; label: string }[];
  work?: AdminWork;
  action: (prev: WorkFormState, formData: FormData) => Promise<WorkFormState>;
};

export function WorkForm({ categories, work, action }: Props) {
  const [state, formAction, pending] = useActionState<WorkFormState, FormData>(action, null);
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
        <input name="title" defaultValue={work?.title ?? ""} maxLength={80} required />
        {err("title")}
      </label>
      <label className="admin-field">
        <span>분야</span>
        <select name="category_slug" defaultValue={work?.categorySlug ?? categories[0]?.slug ?? ""}>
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
        <input name="location" defaultValue={work?.location ?? ""} maxLength={80} />
        {err("location")}
      </label>
      <label className="admin-field">
        <span>완료일</span>
        <input name="completed_on" defaultValue={work?.completedOn ?? ""} placeholder="YYYY-MM-DD" />
        {err("completed_on")}
      </label>
      <label className="admin-field">
        <span>순서</span>
        <input name="sort_order" type="number" min={0} max={9999} defaultValue={work?.sortOrder ?? 0} />
        {err("sort_order")}
      </label>
      <label className="admin-field admin-field--check">
        <input type="checkbox" name="is_published" defaultChecked={work?.isPublished ?? false} />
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

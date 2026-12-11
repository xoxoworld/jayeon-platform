"use client";

import { useActionState, useState } from "react";
import type { WorkFormState } from "@/app/admin/(panel)/works/actions";
import type { AdminWork } from "@/lib/admin/works";
import type { Region } from "@/lib/data/types";
import { CLIENT_LABEL, STATUS_LABEL } from "@/lib/portfolio/format";

type Props = {
  categories: { slug: string; label: string }[];
  regions: Region[];
  work?: AdminWork;
  action: (prev: WorkFormState, formData: FormData) => Promise<WorkFormState>;
};

export function WorkForm({ categories, regions, work, action }: Props) {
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
    region_code: work?.regionCode ?? "",
    status: work?.status ?? "completed",
    started_on: work?.startedOn ?? "",
    completed_on: work?.completedOn ?? "",
    scale: work?.scale ?? "",
    client_type: work?.clientType ?? "",
    summary: work?.summary ?? "",
    is_featured: work?.isFeatured ?? false,
    sort_order: String(work?.sortOrder ?? 0),
    is_published: work?.isPublished ?? false,
  });
  type TextKey =
    | "title"
    | "category_slug"
    | "region_code"
    | "started_on"
    | "completed_on"
    | "scale"
    | "client_type"
    | "summary"
    | "sort_order";
  const bind = (k: TextKey) => ({
    name: k,
    value: v[k],
    onChange: (e: { target: { value: string } }) => setV((p) => ({ ...p, [k]: e.target.value })),
  });
  // Selects must be remounted with defaultValue: a controlled <select> leaves no defaultSelected for the reset to restore.
  const bindSelect = (k: TextKey) => {
    const { value, ...rest } = bind(k);
    return { ...rest, defaultValue: value };
  };
  const inProgress = v.status === "in_progress";
  const noRegions = regions.length === 0;
  const sidos = [...new Set(regions.map((r) => r.sido))];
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
        <input {...bind("title")} maxLength={80} />
        {err("title")}
      </label>
      <label className="admin-field">
        <span>분야</span>
        <select key={`category-${round}`} {...bindSelect("category_slug")}>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.label}
            </option>
          ))}
        </select>
        {err("category_slug")}
      </label>
      <label className="admin-field">
        <span>지역</span>
        <select key={`region-${round}`} {...bindSelect("region_code")} disabled={noRegions}>
          <option value="">선택 안 함</option>
          {sidos.map((sido) => (
            <optgroup key={sido} label={sido}>
              {regions
                .filter((r) => r.sido === sido)
                .map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        {noRegions && (
          <>
            {/* A disabled select is not submitted: carry the current value so a save keeps it. */}
            <input type="hidden" name="region_code" value={v.region_code} />
            <small>지역 목록을 불러오지 못했습니다</small>
          </>
        )}
        {err("region_code")}
      </label>
      <fieldset key={`status-${round}`} className="admin-field admin-field__radios">
        <legend>상태</legend>
        {(["completed", "in_progress"] as const).map((st) => (
          <label key={st}>
            <input
              type="radio"
              name="status"
              value={st}
              checked={v.status === st}
              onChange={() =>
                setV((p) => ({ ...p, status: st, completed_on: st === "in_progress" ? "" : p.completed_on }))
              }
            />
            {STATUS_LABEL[st]}
          </label>
        ))}
        {err("status")}
      </fieldset>
      <label className="admin-field">
        <span>착공일</span>
        <input {...bind("started_on")} placeholder="YYYY-MM-DD" />
        {err("started_on")}
      </label>
      <label className="admin-field">
        <span>준공일</span>
        <input {...bind("completed_on")} placeholder="YYYY-MM-DD" disabled={inProgress} />
        {err("completed_on")}
      </label>
      <label className="admin-field">
        <span>현장 규모</span>
        <input {...bind("scale")} maxLength={40} />
        {err("scale")}
      </label>
      <label className="admin-field">
        <span>발주처</span>
        <select key={`client-${round}`} {...bindSelect("client_type")}>
          <option value="">선택 안 함</option>
          {(Object.keys(CLIENT_LABEL) as (keyof typeof CLIENT_LABEL)[]).map((c) => (
            <option key={c} value={c}>
              {CLIENT_LABEL[c]}
            </option>
          ))}
        </select>
        {err("client_type")}
      </label>
      <div className="admin-field">
        <label htmlFor="work-summary">소개</label>
        <textarea id="work-summary" {...bind("summary")} maxLength={300} rows={4} />
        <span className="admin-field__hint">{v.summary.length}/300</span>
        {err("summary")}
      </div>
      <label className="admin-field">
        <span>순서</span>
        <input {...bind("sort_order")} type="number" min={0} max={9999} />
        {err("sort_order")}
      </label>
      <label className="admin-field admin-field--check">
        <input
          key={`featured-${round}`}
          type="checkbox"
          name="is_featured"
          checked={v.is_featured}
          onChange={(e) => setV((p) => ({ ...p, is_featured: e.target.checked }))}
        />
        <span>대표 실적</span>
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

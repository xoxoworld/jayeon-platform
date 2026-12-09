"use client";

import { useActionState, useState } from "react";
import type { ContentFormState } from "@/app/admin/(panel)/faqs/actions";
import { saveSiteStats } from "@/app/admin/(panel)/settings/actions";
import type { AdminStat } from "@/lib/admin/content";
import { STAT_LABEL_MAX, STAT_SUFFIX_MAX } from "@/lib/content/limits";

export function SiteStatsForm({ stats }: { stats: AdminStat[] }) {
  // Controlled: React 19 resets uncontrolled fields after every form action, errors included.
  const [v, setV] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const s of stats) {
      init[`${s.key}.label`] = s.label;
      init[`${s.key}.value`] = String(s.value);
      init[`${s.key}.suffix`] = s.suffix;
    }
    return init;
  });
  // The success message describes the saved values: hide it as soon as a field changes again.
  const [edited, setEdited] = useState(false);
  const [state, formAction, pending] = useActionState<ContentFormState, FormData>((prev, fd) => {
    setEdited(false);
    return saveSiteStats(prev, fd);
  }, null);
  const fields = state && !state.ok ? (state.fields ?? {}) : {};
  const bind = (name: string) => ({
    name,
    value: v[name] ?? "",
    onChange: (e: { target: { value: string } }) => {
      setEdited(true);
      setV((p) => ({ ...p, [name]: e.target.value }));
    },
  });
  const err = (...names: string[]) =>
    names.map((n) =>
      fields[n] ? (
        <span key={n} className="admin-field__error" role="alert">
          {fields[n]}
        </span>
      ) : null,
    );

  return (
    <form action={formAction}>
      <table className="admin-table">
        <thead>
          <tr>
            <th scope="col">라벨</th>
            <th scope="col">값</th>
            <th scope="col">접미사</th>
          </tr>
        </thead>
        <tbody>
          {stats.map((s) => (
            <tr key={s.key}>
              <td>
                <textarea
                  {...bind(`${s.key}.label`)}
                  rows={2}
                  maxLength={STAT_LABEL_MAX}
                  aria-label={`${s.key} 라벨`}
                />
                {err(`${s.key}.label`)}
              </td>
              <td>
                <input {...bind(`${s.key}.value`)} inputMode="numeric" aria-label={`${s.key} 값`} />
                {err(`${s.key}.value`)}
              </td>
              <td>
                <input {...bind(`${s.key}.suffix`)} maxLength={STAT_SUFFIX_MAX} aria-label={`${s.key} 접미사`} />
                {err(`${s.key}.suffix`)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="admin-controls__row">
        <button type="submit" className="admin-btn admin-btn--primary" disabled={pending}>
          저장
        </button>
        {state?.ok && state.message && !edited && (
          <span className="admin-alert admin-alert--ok" role="status">
            {state.message}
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

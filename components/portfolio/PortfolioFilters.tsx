"use client";

import { useEffect, useState } from "react";
import type { WorkStatus } from "@/lib/data/types";
import type { PortfolioFilters as Filters } from "@/lib/portfolio/filters";

const STATUS_OPTIONS: { value: WorkStatus | "all"; label: string }[] = [
  { value: "all", label: "전체" },
  { value: "in_progress", label: "진행중" },
  { value: "completed", label: "준공" },
];

const VIEW_OPTIONS: { value: Filters["view"]; label: string }[] = [
  { value: "list", label: "목록" },
  { value: "map", label: "지도" },
];

export function PortfolioFilters({
  filters,
  years,
  onChange,
}: {
  filters: Filters;
  years: number[];
  onChange: (patch: Partial<Filters>) => void;
}) {
  const [text, setText] = useState(filters.q);

  // Follow external changes (e.g. 필터 초기화) by adjusting state during render.
  const [seenQ, setSeenQ] = useState(filters.q);
  if (seenQ !== filters.q) {
    setSeenQ(filters.q);
    setText(filters.q);
  }

  // Debounce typing so each keystroke does not re-filter and rewrite the URL.
  useEffect(() => {
    if (text.trim() === filters.q) return;
    const t = setTimeout(() => onChange({ q: text.trim() }), 200);
    return () => clearTimeout(t);
  }, [text, filters.q, onChange]);

  return (
    <div className="work__controls">
      <div className="work__field work__field--search">
        <label htmlFor="work-q">실적 검색</label>
        <input
          id="work-q"
          type="search"
          value={text}
          maxLength={50}
          placeholder="현장명, 지역, 내용 검색"
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      <div className="work__field">
        <label htmlFor="work-year">준공 연도</label>
        <select
          id="work-year"
          value={filters.year ?? ""}
          onChange={(e) => onChange({ year: e.target.value ? Number(e.target.value) : null })}
        >
          <option value="">전체 연도</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}년
            </option>
          ))}
        </select>
      </div>
      <div className="work__seg" role="group" aria-label="보기 방식">
        {VIEW_OPTIONS.map((o) => (
          <button key={o.value} type="button" aria-pressed={filters.view === o.value} onClick={() => onChange({ view: o.value })}>
            {o.label}
          </button>
        ))}
      </div>
      <div className="work__seg" role="group" aria-label="진행 상태">
        {STATUS_OPTIONS.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={filters.status === o.value}
            onClick={() => onChange({ status: o.value })}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

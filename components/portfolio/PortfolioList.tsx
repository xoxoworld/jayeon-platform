"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { Category, Region, Work } from "@/lib/data/types";
import { applyFilters, DEFAULT_FILTERS, toSearch, workYears, type PortfolioFilters as Filters } from "@/lib/portfolio/filters";
import { PortfolioFilters } from "./PortfolioFilters";
import { PortfolioMapView } from "./PortfolioMapView";
import { WorkCard } from "./WorkCard";

const PER_PAGE = 12;

export function PortfolioList({
  works,
  categories,
  initial,
}: {
  works: Work[];
  categories: Category[];
  regions: Region[];
  initial: Filters;
}) {
  const pathname = usePathname();
  const [filters, setFilters] = useState(initial);
  const [shown, setShown] = useState(PER_PAGE);

  const years = useMemo(() => workYears(works), [works]);
  const filtered = useMemo(() => applyFilters(works, filters), [works, filters]);
  const visible = filtered.slice(0, shown);

  // Latest committed filters, so patches (e.g. a debounced q) merge onto current state
  // and the setState updater stays pure.
  const filtersRef = useRef(filters);

  const update = useCallback(
    (patch: Partial<Filters>) => {
      const next = { ...filtersRef.current, ...patch };
      filtersRef.current = next;
      setFilters(next);
      setShown(PER_PAGE);
      // URL-only update: Next syncs history.replaceState with its router, so no server
      // round-trip and no remount (which would drop keyboard focus and "더보기" state).
      window.history.replaceState(null, "", pathname + toSearch(next));
    },
    [pathname],
  );

  const category = filters.cat;
  const tabs: Category[] = [{ slug: "all", label: "전체" }, ...categories];
  const tabId = (slug: string) => `work-tab-${slug}`;

  // ARIA tabs keyboard pattern: arrows move + select, Home/End jump.
  const onTabKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex((t) => t.slug === category);
    const next =
      e.key === "ArrowRight" ? (i + 1) % tabs.length
      : e.key === "ArrowLeft" ? (i - 1 + tabs.length) % tabs.length
      : e.key === "Home" ? 0
      : e.key === "End" ? tabs.length - 1
      : -1;
    if (next < 0) return;
    e.preventDefault();
    update({ cat: tabs[next].slug });
    document.getElementById(tabId(tabs[next].slug))?.focus();
  };

  return (
    <section className="work sub-con">
      <div className="inner">
        <div className="work__filter" role="tablist" aria-label="공사 분야" onKeyDown={onTabKey}>
          {tabs.map((tab) => (
            <button
              key={tab.slug}
              type="button"
              role="tab"
              id={tabId(tab.slug)}
              className={category === tab.slug ? "is-active" : undefined}
              aria-selected={category === tab.slug}
              aria-controls="work-panel"
              tabIndex={category === tab.slug ? 0 : -1}
              onClick={() => update({ cat: tab.slug })}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <PortfolioFilters filters={filters} years={years} onChange={update} />

        <div id="work-panel" role="tabpanel" aria-labelledby={tabId(category)}>
          <p className="work__count" aria-live="polite">
            총 <strong>{filtered.length}</strong>건
          </p>

          {filtered.length === 0 ? (
            <div className="work__empty">
              <p>조건에 맞는 실적이 없습니다</p>
              <button type="button" className="btn btn--line" onClick={() => update({ ...DEFAULT_FILTERS })}>
                필터 초기화
              </button>
            </div>
          ) : filters.view === "map" ? (
            <PortfolioMapView works={filtered} />
          ) : (
            <ul className="work__list">
              {visible.map((work, i) => (
                <li key={work.id} style={{ animationDelay: `${(i % PER_PAGE) * 0.05}s` }}>
                  <WorkCard work={work} />
                </li>
              ))}
            </ul>
          )}

          {filters.view === "list" && shown < filtered.length && (
            <div className="work__more">
              <button type="button" className="btn btn--line" onClick={() => setShown((n) => n + PER_PAGE)}>
                더보기 +
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

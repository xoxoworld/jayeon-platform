"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import type { Work } from "@/lib/data/types";
import { groupByRegion } from "@/lib/portfolio/regions";
import { RegionList } from "./RegionList";
import { WorkCard } from "./WorkCard";

// Map code stays out of the list view's bundle and never runs on the server.
const RegionMap = dynamic(() => import("./RegionMap").then((m) => m.RegionMap), { ssr: false });

export function PortfolioMapView({ works }: { works: Work[] }) {
  const groups = useMemo(() => groupByRegion(works), [works]);
  const [picked, setPicked] = useState<string | null>(null);
  const group = groups.find((g) => g.region.code === picked) ?? null;
  const selected = group?.region.code ?? null;
  const select = (code: string) => setPicked((cur) => (cur === code ? null : code));

  if (groups.length === 0) return <p className="work__empty">지도에 표시할 실적이 없습니다</p>;

  return (
    <div className="work__map">
      <div className="work__map-top">
        <RegionMap groups={groups} selected={selected} onSelect={select} />
        <div className="work__map-side">
          <h2 className="work__map-tit">지역별 실적</h2>
          <RegionList groups={groups} selected={selected} onSelect={select} />
        </div>
      </div>
      {group && (
        <section className="work__map-works" aria-label={`${group.region.name} 실적`}>
          <h2 className="work__map-tit">
            {group.region.name} 실적 <strong>{group.works.length}</strong>건
          </h2>
          <ul className="work__list">
            {group.works.map((w) => (
              <li key={w.id}>
                <WorkCard work={w} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

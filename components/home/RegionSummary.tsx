import Link from "next/link";
import type { Work } from "@/lib/data/types";
import { regionSummary } from "@/lib/home/trust";

/** Where the company has worked, from the real works list. Hidden when no work has a region. */
export function RegionSummary({ works }: { works: Work[] }) {
  const summary = regionSummary(works);
  if (!summary) return null;
  return (
    <div className="region-summary" data-reveal>
      <div className="region-summary__head">
        <span className="region-summary__en">SERVICE AREA</span>
        <strong className="region-summary__tit">
          수도권 <em>{summary.regionCount}개 시 · 군 · 구</em>에서 시공했습니다
        </strong>
      </div>
      <ol className="region-summary__list">
        {summary.top.map((r) => (
          <li key={r.label}>
            <span>{r.label}</span>
            <b>{r.count}건</b>
          </li>
        ))}
      </ol>
      <Link href="/portfolio?view=map" className="btn btn--line btn--arrow">지도에서 보기</Link>
    </div>
  );
}

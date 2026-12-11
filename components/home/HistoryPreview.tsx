import Link from "next/link";
import { HISTORY } from "@/lib/content/trust";
import { recentHistory } from "@/lib/home/trust";
import { DemoBadge } from "./DemoBadge";

/** The latest five history entries, with a link to the full timeline. Demo data. */
export function HistoryPreview() {
  const since = Math.min(...HISTORY.map((h) => h.year));
  return (
    <section className="history-preview" data-demo>
      <div className="inner history-preview__inner">
        <div className="history-preview__head" data-reveal>
          <div className="sec-tit sec-tit--white">
            <span className="sec-tit__en">HISTORY</span>
            <h3 className="sec-tit__ko">
              {since}년부터 쌓아 온 현장 <DemoBadge />
            </h3>
          </div>
          <Link href="/company#history" className="btn btn--line-white btn--arrow">전체 연혁</Link>
        </div>
        <ol className="history-preview__list" data-reveal>
          {recentHistory(HISTORY).map((h) => (
            <li key={`${h.year}-${h.month ?? 0}-${h.text}`}>
              <span className="history-preview__date">
                {h.year}
                {h.month ? `.${String(h.month).padStart(2, "0")}` : ""}
              </span>
              <p>{h.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

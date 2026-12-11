"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useState } from "react";
import type { Work } from "@/lib/data/types";
import { CLIENT_LABEL, STATUS_LABEL, formatPeriod, regionLabel, workTitle } from "@/lib/portfolio/format";
import { WorkViewer } from "./WorkViewer";

export function WorkDetail({ work, prev, next }: { work: Work; prev: Work | null; next: Work | null }) {
  const [viewer, setViewer] = useState<number | null>(null);
  const close = useCallback(() => setViewer(null), []);
  const title = workTitle(work);
  const rows: [string, string | null][] = [
    ["분야", work.categoryLabel],
    ["지역", work.region ? regionLabel(work.region) : null],
    ["공사기간", formatPeriod(work)],
    ["규모", work.scale],
    ["건축주", work.clientType ? CLIENT_LABEL[work.clientType] : null],
  ];
  const photos = work.images.length > 0 ? work.images : [{ url: work.coverUrl, thumbUrl: work.coverUrl }];

  return (
    <>
      <section className="sub-visual work-hero">
        <div className="sub-visual__bg">
          <Image src={work.coverUrl} alt="" fill priority sizes="100vw" />
        </div>
        <button type="button" className="work-hero__open" aria-label="시공 사진 크게 보기" onClick={() => setViewer(0)}></button>
      </section>

      <article className="work-detail sub-con">
        <div className="inner">
        <p className="work-detail__badges">
          <span className="work-detail__badge">{work.categoryLabel}</span>
          <span className={`work-detail__badge${work.status === "in_progress" ? " is-progress" : ""}`}>{STATUS_LABEL[work.status]}</span>
        </p>
        <h1 className="work-detail__tit">{title}</h1>
        {work.summary && <p className="work-detail__summary">{work.summary}</p>}

        <section className="work-detail__info">
          <h2>공사 정보</h2>
          <dl>
            {rows.map(([term, value]) =>
              value ? (
                <div key={term}>
                  <dt>{term}</dt>
                  <dd>{value}</dd>
                </div>
              ) : null,
            )}
          </dl>
        </section>

        {photos.length > 1 && (
          <ul className="work-detail__gallery">
            {photos.map((img, i) => (
              <li key={img.url}>
                <button type="button" aria-label={`사진 ${i + 1} 크게 보기`} onClick={() => setViewer(i)}>
                  <Image src={img.thumbUrl} alt={`${title} 시공 사진 ${i + 1}`} fill sizes="(max-width: 768px) 50vw, 33vw" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <nav className="work-detail__nav" aria-label="실적 이동">
          {prev ? (
            <Link href={`/portfolio/${prev.id}`} className="work-detail__prev" rel="prev">
              <span aria-hidden="true">←</span> 이전 실적
            </Link>
          ) : (
            <span></span>
          )}
          <Link href="/portfolio" className="work-detail__list">목록으로</Link>
          {next ? (
            <Link href={`/portfolio/${next.id}`} className="work-detail__next" rel="next">
              다음 실적 <span aria-hidden="true">→</span>
            </Link>
          ) : (
            <span></span>
          )}
        </nav>

        <p className="work-detail__cta">
          <Link href="/contact" className="btn btn--primary btn--arrow">비슷한 공사 견적문의</Link>
        </p>
        </div>
      </article>

      {viewer !== null && <WorkViewer images={photos} title={title} index={viewer} onClose={close} />}
    </>
  );
}

"use client";

import { useCallback, useRef, useState } from "react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import type { Category, Work } from "@/lib/data/types";
import { WorkViewer } from "./WorkViewer";

const PER_PAGE = 12;

export function PortfolioList({
  works,
  categories,
  initialCategory,
}: {
  works: Work[];
  categories: Category[];
  initialCategory: string | "all";
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [category, setCategory] = useState(initialCategory);
  const [shown, setShown] = useState(PER_PAGE);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);

  const filtered = category === "all" ? works : works.filter((w) => w.category === category);
  const visible = filtered.slice(0, shown);

  const select = (slug: string) => {
    setCategory(slug);
    setShown(PER_PAGE);
    router.replace(slug === "all" ? pathname : `${pathname}?cat=${slug}`, { scroll: false });
  };

  const closeViewer = useCallback(() => {
    setViewerIndex(null);
    opener.current?.focus();
  }, []);

  const tabs: Category[] = [{ slug: "all", label: "전체" }, ...categories];

  return (
    <section className="work sub-con">
      <div className="inner">
        <div className="work__filter" role="tablist" aria-label="공사 분야">
          {tabs.map((tab) => (
            <button
              key={tab.slug}
              type="button"
              role="tab"
              className={category === tab.slug ? "is-active" : undefined}
              aria-selected={category === tab.slug}
              onClick={() => select(tab.slug)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <p className="work__count">
          총 <strong>{filtered.length}</strong>건
        </p>

        {filtered.length === 0 ? (
          <p className="work__empty">등록된 시공실적이 없습니다.</p>
        ) : (
          <ul className="work__list">
            {visible.map((work, i) => (
              <li key={work.id} style={{ animationDelay: `${(i % PER_PAGE) * 0.05}s` }}>
                <button
                  type="button"
                  onClick={(e) => {
                    opener.current = e.currentTarget;
                    setViewerIndex(i);
                  }}
                >
                  <div className="work__img">
                    <Image
                      src={work.images[0]?.thumbUrl ?? work.coverUrl}
                      alt={`${work.categoryLabel} 시공 사진`}
                      fill
                      sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
                    />
                  </div>
                  <span className="work__cate">{work.categoryLabel}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {shown < filtered.length && (
          <div className="work__more">
            <button type="button" className="btn btn--line" onClick={() => setShown((n) => n + PER_PAGE)}>
              더보기 +
            </button>
          </div>
        )}
      </div>

      {viewerIndex !== null && <WorkViewer works={filtered} index={viewerIndex} onClose={closeViewer} />}
    </section>
  );
}

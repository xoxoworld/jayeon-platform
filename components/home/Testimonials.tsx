import Link from "next/link";
import type { Work } from "@/lib/data/types";
import { TESTIMONIALS } from "@/lib/content/trust";
import { testimonialWork } from "@/lib/home/trust";
import { DemoBadge } from "./DemoBadge";

/** Customer quotes. Demo data; a card links to a matching real work when there is one. */
export function Testimonials({ works }: { works: Work[] }) {
  return (
    <section className="testimonials" data-demo>
      <div className="inner">
        <div className="sec-tit" data-reveal>
          <span className="sec-tit__en">REVIEWS</span>
          <h3 className="sec-tit__ko">
            고객 후기 <DemoBadge />
          </h3>
        </div>
        <ul className="testimonials__list">
          {TESTIMONIALS.map((t) => {
            const work = testimonialWork(t, works);
            const body = (
              <>
                <p className="testimonials__quote">{t.quote}</p>
                <span className="testimonials__who">{t.who}</span>
                {work && <span className="testimonials__more">시공 사례 보기</span>}
              </>
            );
            return (
              <li key={t.who} className="testimonials__item" data-reveal>
                {work ? (
                  <Link href={`/portfolio/${work.id}`} aria-label={`${t.who} 후기, 시공 사례 보기`}>
                    {body}
                  </Link>
                ) : (
                  <article>{body}</article>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

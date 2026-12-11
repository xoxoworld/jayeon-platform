import Link from "next/link";
import { SITE } from "@/lib/site";
import { telHref } from "@/components/layout/nav";

/** Three ways to get in touch, right under the hero. */
export function QuickCta() {
  return (
    <section className="quick-cta" aria-label="상담 방법 선택">
      <div className="inner quick-cta__inner">
        <p className="quick-cta__lead">
          <strong>공사 계획이 있으신가요?</strong> 현장 확인 후 정확한 견적을 안내해 드립니다.
        </p>
        <ul className="quick-cta__list">
          <li>
            <Link href="/contact" className="quick-cta__item">
              <span className="quick-cta__label">견적문의</span>
              <span className="quick-cta__desc">온라인으로 공사 내용 남기기</span>
            </Link>
          </li>
          <li>
            <Link href="/contact/visit" className="quick-cta__item">
              <span className="quick-cta__label">방문예약</span>
              <span className="quick-cta__desc">현장 방문 날짜 바로 잡기</span>
            </Link>
          </li>
          <li>
            <a href={telHref(SITE.phone)} className="quick-cta__item quick-cta__item--tel">
              <span className="quick-cta__label">전화 상담</span>
              <span className="quick-cta__desc">{SITE.phone}</span>
            </a>
          </li>
        </ul>
      </div>
    </section>
  );
}

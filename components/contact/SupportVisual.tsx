import { SubVisualBg } from "@/components/common/SubVisualBg";
import Link from "next/link";

/** Shared sub-visual + tabs for 고객지원 (견적문의 / 방문 예약 / 자주 묻는 질문). */
export function SupportVisual({ active }: { active: "contact" | "visit" | "faq" }) {
  return (
    <>
      <section className="sub-visual">
        <SubVisualBg src="/images/portfolio/5795.webp" />
        <div className="sub-visual__txt">
          <p className="sub-visual__en">SUPPORT</p>
          <h2 className="sub-visual__tit">고객지원</h2>
        </div>
      </section>
      <nav className="sub-tab" aria-label="고객지원 메뉴">
        <ul>
          <li>
            <Link href="/contact" className={active === "contact" ? "is-active" : undefined} aria-current={active === "contact" ? "page" : undefined}>
              견적문의
            </Link>
          </li>
          <li>
            <Link href="/contact/visit" className={active === "visit" ? "is-active" : undefined} aria-current={active === "visit" ? "page" : undefined}>
              방문 예약
            </Link>
          </li>
          <li>
            <Link href="/contact/faq" className={active === "faq" ? "is-active" : undefined} aria-current={active === "faq" ? "page" : undefined}>
              자주 묻는 질문
            </Link>
          </li>
        </ul>
      </nav>
    </>
  );
}

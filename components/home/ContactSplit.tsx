import Link from "next/link";
import { SITE } from "@/lib/site";
import { telHref } from "@/components/layout/nav";
import { CoverBg } from "@/components/common/CoverBg";

/** Closing call to action: quote request or visit booking, plus the phone. */
export function ContactSplit() {
  return (
    <section className="main-contact">
      <CoverBg className="main-contact__bg" src="/images/portfolio/5795.webp" defer />
      <div className="inner" data-reveal>
        <p className="main-contact__en">CONTACT US</p>
        <h3 className="main-contact__tit">공사 상담이 필요하신가요?</h3>
        <p className="main-contact__desc">편한 방법을 골라 주세요. 현장 확인 후 정확한 견적을 안내해 드립니다.</p>

        <ul className="contact-split">
          <li>
            <Link href="/contact" className="contact-split__card">
              <span className="contact-split__en">ONLINE QUOTE</span>
              <strong>온라인 견적문의</strong>
              <p>공사 종류와 지역, 내용을 남기시면 담당자가 연락드립니다.</p>
              <span className="contact-split__go">문의 남기기</span>
            </Link>
          </li>
          <li>
            <Link href="/contact/visit" className="contact-split__card">
              <span className="contact-split__en">SITE VISIT</span>
              <strong>현장 방문 예약</strong>
              <p>가능한 날짜와 시간을 골라 현장 확인을 바로 예약하세요.</p>
              <span className="contact-split__go">예약하기</span>
            </Link>
          </li>
        </ul>

        <a href={telHref(SITE.phone)} className="main-contact__tel">
          <span>전화 상담</span>
          {SITE.phone}
        </a>
      </div>
    </section>
  );
}

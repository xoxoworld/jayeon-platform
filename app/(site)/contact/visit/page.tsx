import type { Metadata } from "next";
import { SITE } from "@/lib/site";
import { telHref } from "@/components/layout/nav";
import { SupportVisual } from "@/components/contact/SupportVisual";
import { VisitBooking } from "@/components/contact/VisitBooking";

export const metadata: Metadata = {
  title: "방문 예약",
  description: "원하는 날짜와 시간을 고르면 담당자가 직접 현장을 확인하러 방문합니다.",
};

export default function Page() {
  return (
    <main id="container">
      <SupportVisual active="visit" />
      <section className="contact sub-con">
        <div className="inner">
          <div className="contact__side" data-reveal>
            <div className="sec-tit">
              <span className="sec-tit__en">SITE VISIT</span>
              <h3 className="sec-tit__ko">
                현장 방문
                <br />
                예약
              </h3>
              <p className="sec-tit__desc">
                원하시는 날짜와 시간을 고르시면
                <br />
                담당자가 직접 현장을 확인합니다.
              </p>
            </div>
            <a href={telHref(SITE.phone)} className="contact__tel">
              <span>전화 상담</span>
              {SITE.phone}
            </a>
            <p className="form-notice">* 방문 예약은 별도로 배포한 예약 API(visit-booking-api)와 연동됩니다.</p>
          </div>
          <VisitBooking apiUrl={process.env.NEXT_PUBLIC_VISIT_API_URL} />
        </div>
      </section>
    </main>
  );
}

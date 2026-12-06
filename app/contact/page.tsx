import type { Metadata } from "next";
import { SITE } from "@/lib/site";
import { telHref } from "@/components/layout/nav";
import { SupportVisual } from "@/components/contact/SupportVisual";
import { ContactForm } from "@/components/contact/ContactForm";

export const metadata: Metadata = { title: "견적문의" };

export default function Page() {
  return (
    <main id="container">
      <SupportVisual active="contact" />
      <section className="contact sub-con">
        <div className="inner">
          <div className="contact__side" data-reveal>
            <div className="sec-tit">
              <span className="sec-tit__en">CONTACT US</span>
              <h3 className="sec-tit__ko">
                공사 상담 및<br />
                견적문의
              </h3>
              <p className="sec-tit__desc">현장 확인 후 정확한 견적을 안내해 드립니다.</p>
            </div>
            <a href={telHref(SITE.phone)} className="contact__tel">
              <span>전화 상담</span>
              {SITE.phone}
            </a>
            <dl className="contact__info">
              <div>
                <dt>E-mail</dt>
                <dd>
                  <a href={`mailto:${SITE.email}`}>{SITE.email}</a>
                </dd>
              </div>
              <div>
                <dt>Address</dt>
                <dd>{SITE.address}</dd>
              </div>
            </dl>
          </div>
          <ContactForm disabled />
        </div>
      </section>
    </main>
  );
}

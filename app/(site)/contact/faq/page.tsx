import type { Metadata } from "next";
import Link from "next/link";
import { getFaqs } from "@/lib/data";
import { SITE } from "@/lib/site";
import { telHref } from "@/components/layout/nav";
import { SupportVisual } from "@/components/contact/SupportVisual";
import { FaqList } from "@/components/contact/FaqList";

export const metadata: Metadata = {
  title: "자주 묻는 질문",
  description: "견적, 공사 기간, 현장 방문 등 자연건축에 자주 묻는 질문과 답변을 모았습니다.",
};

export default async function Page() {
  const faqs = await getFaqs();
  return (
    <main id="container">
      <SupportVisual active="faq" />
      <section className="faq sub-con">
        <div className="inner">
          <div className="sec-tit sec-tit--center" data-reveal>
            <span className="sec-tit__en">FAQ</span>
            <h3 className="sec-tit__ko">자주 묻는 질문</h3>
            <p className="sec-tit__desc">궁금한 점이 해결되지 않으셨다면 언제든 전화로 문의해 주세요.</p>
          </div>
          <FaqList faqs={faqs} />
          <div className="faq__more" data-reveal>
            <p>찾으시는 답변이 없나요?</p>
            <div>
              <a href={telHref(SITE.phone)} className="btn btn--line">
                전화 상담
              </a>
              <Link href="/contact" className="btn btn--primary btn--arrow">
                온라인 견적문의
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

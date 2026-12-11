import Link from "next/link";
import type { Faq } from "@/lib/data/types";

/** The first four FAQs from Supabase, expandable without JS. Hidden when there are none. */
export function FaqPreview({ faqs }: { faqs: Faq[] }) {
  if (faqs.length === 0) return null;
  return (
    <section className="faq-preview">
      <div className="inner faq-preview__inner">
        <div className="faq-preview__head" data-reveal>
          <div className="sec-tit">
            <span className="sec-tit__en">FAQ</span>
            <h3 className="sec-tit__ko">자주 묻는 질문</h3>
          </div>
          <Link href="/contact/faq" className="btn btn--line btn--arrow">자주 묻는 질문 전체 보기</Link>
        </div>
        <div className="faq-preview__list" data-reveal>
          {faqs.slice(0, 4).map((f) => (
            <details key={f.id} className="faq-preview__item">
              <summary>{f.question}</summary>
              <p>{f.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

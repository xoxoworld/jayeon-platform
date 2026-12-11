import { STRENGTHS } from "@/lib/content/trust";

const ICONS = [
  // 직영 시공: helmet
  <path key="0" d="M4 17h16M6 17v-3a6 6 0 0 1 12 0v3M12 8V5" />,
  // 투명한 견적: document
  <path key="1" d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5" />,
  // 하자 보수: wrench
  <path key="2" d="M14.5 5.5a4 4 0 0 0-5 5L4 16l4 4 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-3-3z" />,
  // 안전 관리: shield
  <path key="3" d="M12 3l7 3v6c0 4-3 7.5-7 9-4-1.5-7-5-7-9V6zM9 12l2 2 4-4" />,
];

/** Why choose the company: four strengths. */
export function Strengths() {
  return (
    <section className="strengths">
      <div className="inner">
        <div className="sec-tit sec-tit--center" data-reveal>
          <span className="sec-tit__en">WHY JAYEON</span>
          <h3 className="sec-tit__ko">자연건축을 선택하는 이유</h3>
        </div>
        <ul className="strengths__list">
          {STRENGTHS.map((s, i) => (
            <li key={s.title} className="strengths__item" data-reveal>
              <svg className="strengths__icon" viewBox="0 0 24 24" aria-hidden="true">
                {ICONS[i]}
              </svg>
              <strong>{s.title}</strong>
              <p>{s.desc}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

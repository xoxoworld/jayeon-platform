import { SubVisualBg } from "@/components/common/SubVisualBg";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "회사소개",
  description: "자연과 사람을 생각하는 건축을 지향하는 자연건축의 인사말과 비전을 소개합니다.",
};

export default function Page() {
  return (
    <main id="container">
      <section className="sub-visual">
          <SubVisualBg src="/images/portfolio/5842.webp" />
          <div className="sub-visual__txt">
            <p className="sub-visual__en">COMPANY</p>
            <h2 className="sub-visual__tit">회사소개</h2>
          </div>
        </section>

        <nav className="sub-tab" aria-label="회사소개 메뉴">
          <ul>
            <li><Link href="/company" className="is-active">인사말 · 비전</Link></li>
            <li><Link href="/company/location">오시는 길</Link></li>
          </ul>
        </nav>



        <section className="greeting sub-con">
          <div className="inner">
            <div className="greeting__img" data-reveal>
              <img src="/images/portfolio/5811.webp" alt="철골 구조물 시공 현장" loading="lazy" />
            </div>
            <div className="greeting__txt" data-reveal>
              <div className="sec-tit">
                <span className="sec-tit__en">GREETING</span>
                <h3 className="sec-tit__ko">자연과 사람을<br />생각하는 건축</h3>
              </div>
              <p>안녕하십니까. 자연건축 홈페이지를 찾아주신 여러분께 감사드립니다.</p>
              <p>자연건축은 철골·판넬 공사부터 주거 및 상업공간 리모델링, 토목·철거, 방수·바닥 공사까지 건축의 여러 분야를 직접 시공하고 있습니다.</p>
              <p>현장마다 조건이 다르기 때문에 저희는 먼저 현장을 직접 보고, 고객의 이야기를 충분히 듣는 것에서 시작합니다. 화려함보다는 오래 쓸 수 있는 튼튼하고 실용적인 공간을 만드는 것이 저희의 목표입니다.</p>
              <p>작은 공사 하나도 정성을 다해 책임지고 마무리하겠습니다. 감사합니다.</p>
              <p className="greeting__sign">자연건축 대표 <strong>(데모)</strong></p>
            </div>
          </div>
        </section>


        <section className="vision">
          <div className="inner">
            <div className="sec-tit sec-tit--center sec-tit--white" data-reveal>
              <span className="sec-tit__en">CORE VALUE</span>
              <h3 className="sec-tit__ko">자연건축이 일하는 방식</h3>
            </div>
            <ul className="vision__list">
              <li data-reveal>
                <span className="vision__num">01</span>
                <strong>현장 중심</strong>
                <p>직접 현장을 확인하고<br />조건에 맞는 공법을 제안합니다.</p>
              </li>
              <li data-reveal>
                <span className="vision__num">02</span>
                <strong>정직한 견적</strong>
                <p>공사 범위와 비용을<br />투명하게 안내합니다.</p>
              </li>
              <li data-reveal>
                <span className="vision__num">03</span>
                <strong>책임 시공</strong>
                <p>시작부터 마감까지<br />끝까지 책임집니다.</p>
              </li>
            </ul>
          </div>
        </section>

    </main>
  );
}

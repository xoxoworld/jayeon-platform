import { SubVisualBg } from "@/components/common/SubVisualBg";
import Link from "next/link";
import type { Metadata } from "next";
import { AnchorTabs } from "@/components/common/AnchorTabs";

export const metadata: Metadata = {
  title: "사업분야",
  description: "철골·판넬, 주거 인테리어, 상업공간 리모델링, 토목·철거, 방수·바닥까지 자연건축의 사업분야를 소개합니다.",
};

export default function Page() {
  return (
    <main id="container">
      <section className="sub-visual">
          <SubVisualBg src="/images/portfolio/5812.webp" />
          <div className="sub-visual__txt">
            <p className="sub-visual__en">BUSINESS</p>
            <h2 className="sub-visual__tit">사업분야</h2>
          </div>
        </section>

        <nav className="sub-tab sub-tab--sticky biz-tab" aria-label="사업분야 바로가기">
          <ul>
            <li><a href="#steel" className="is-active">철골 · 판넬</a></li>
            <li><a href="#residence">주거 인테리어</a></li>
            <li><a href="#commercial">상업공간 리모델링</a></li>
            <li><a href="#civil">토목 · 철거</a></li>
            <li><a href="#floor">방수 · 바닥</a></li>
          </ul>
        </nav>

        <div className="biz sub-con">
          <div className="inner">

            <section className="biz__item" id="steel">
              <div className="biz__img" data-reveal>
                <img src="/images/portfolio/5812.webp" alt="철골 구조물 시공" loading="lazy" />
              </div>
              <div className="biz__txt" data-reveal>
                <span className="biz__num">01</span>
                <h3 className="biz__tit">철골 · 판넬 공사</h3>
                <p className="biz__desc">공장, 창고, 근린생활시설, 증축 공사 등 철골 구조물 제작·설치부터 샌드위치 판넬 외장 마감까지 직접 시공합니다.</p>
                <ul className="biz__tag">
                  <li>철골 구조</li><li>판넬 외장</li><li>증축</li><li>지붕 공사</li>
                </ul>
                <ul className="biz__thumb">
                  <li><img src="/images/portfolio/5797_s.webp" alt="" loading="lazy" /></li>
                  <li><img src="/images/portfolio/5806_s.webp" alt="" loading="lazy" /></li>
                  <li><img src="/images/portfolio/5819_s.webp" alt="" loading="lazy" /></li>
                </ul>
                <Link href="/portfolio?cat=steel" className="btn btn--line btn--arrow">시공실적 보기</Link>
              </div>
            </section>

            <section className="biz__item" id="residence">
              <div className="biz__img" data-reveal>
                <img src="/images/portfolio/5839.webp" alt="주거 인테리어 시공" loading="lazy" />
              </div>
              <div className="biz__txt" data-reveal>
                <span className="biz__num">02</span>
                <h3 className="biz__tit">주거 인테리어</h3>
                <p className="biz__desc">주방, 욕실, 거실, 방까지 생활 동선과 사용 습관을 고려해 실용적이고 깔끔한 주거공간을 만듭니다.</p>
                <ul className="biz__tag">
                  <li>주방</li><li>욕실</li><li>도배 · 바닥</li><li>전체 리모델링</li>
                </ul>
                <ul className="biz__thumb">
                  <li><img src="/images/portfolio/5846_s.webp" alt="" loading="lazy" /></li>
                  <li><img src="/images/portfolio/5836_s.webp" alt="" loading="lazy" /></li>
                  <li><img src="/images/portfolio/5825_s.webp" alt="" loading="lazy" /></li>
                </ul>
                <Link href="/portfolio?cat=residence" className="btn btn--line btn--arrow">시공실적 보기</Link>
              </div>
            </section>

            <section className="biz__item" id="commercial">
              <div className="biz__img" data-reveal>
                <img src="/images/portfolio/5831.webp" alt="상업공간 리모델링" loading="lazy" />
              </div>
              <div className="biz__txt" data-reveal>
                <span className="biz__num">03</span>
                <h3 className="biz__tit">상업공간 리모델링</h3>
                <p className="biz__desc">매장, 카페, 음식점, 사무실 등 업종과 운영 방식에 맞춰 공간을 새롭게 구성합니다.</p>
                <ul className="biz__tag">
                  <li>매장</li><li>카페 · 음식점</li><li>사무실</li><li>외관 리뉴얼</li>
                </ul>
                <ul className="biz__thumb">
                  <li><img src="/images/portfolio/5852_s.webp" alt="" loading="lazy" /></li>
                  <li><img src="/images/portfolio/5861_s.webp" alt="" loading="lazy" /></li>
                  <li><img src="/images/portfolio/5870_s.webp" alt="" loading="lazy" /></li>
                </ul>
                <Link href="/portfolio?cat=commercial" className="btn btn--line btn--arrow">시공실적 보기</Link>
              </div>
            </section>

            <section className="biz__item" id="civil">
              <div className="biz__img" data-reveal>
                <img src="/images/portfolio/5873.webp" alt="토목 기초 공사" loading="lazy" />
              </div>
              <div className="biz__txt" data-reveal>
                <span className="biz__num">04</span>
                <h3 className="biz__tit">토목 · 철거 공사</h3>
                <p className="biz__desc">기초 및 옹벽, 배관, 아스팔트 포장 등 토목 공사와 기존 건축물 철거, 부지 정리를 진행합니다.</p>
                <ul className="biz__tag">
                  <li>기초 · 옹벽</li><li>배관</li><li>포장</li><li>철거</li>
                </ul>
                <ul className="biz__thumb">
                  <li><img src="/images/portfolio/5808_s.webp" alt="" loading="lazy" /></li>
                  <li><img src="/images/portfolio/5838_s.webp" alt="" loading="lazy" /></li>
                  <li><img src="/images/portfolio/5863_s.webp" alt="" loading="lazy" /></li>
                </ul>
                <Link href="/portfolio?cat=civil" className="btn btn--line btn--arrow">시공실적 보기</Link>
              </div>
            </section>

            <section className="biz__item" id="floor">
              <div className="biz__img" data-reveal>
                <img src="/images/portfolio/5856.webp" alt="에폭시 바닥 시공" loading="lazy" />
              </div>
              <div className="biz__txt" data-reveal>
                <span className="biz__num">05</span>
                <h3 className="biz__tit">방수 · 바닥 공사</h3>
                <p className="biz__desc">옥상·지붕 방수, 에폭시 바닥, 주차장 도장 등 건물의 수명을 늘리는 마감 공사를 시공합니다.</p>
                <ul className="biz__tag">
                  <li>옥상 방수</li><li>에폭시</li><li>주차장 도장</li>
                </ul>
                <ul className="biz__thumb">
                  <li><img src="/images/portfolio/5835_s.webp" alt="" loading="lazy" /></li>
                  <li><img src="/images/portfolio/5857_s.webp" alt="" loading="lazy" /></li>
                  <li><img src="/images/portfolio/5848_s.webp" alt="" loading="lazy" /></li>
                </ul>
                <Link href="/portfolio?cat=floor" className="btn btn--line btn--arrow">시공실적 보기</Link>
              </div>
            </section>

          </div>
        </div>

      <AnchorTabs tabSelector=".biz-tab a" sectionSelector=".biz__item" />
    </main>
  );
}

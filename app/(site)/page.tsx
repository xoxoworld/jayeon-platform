import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { SITE } from "@/lib/site";
import { telHref } from "@/components/layout/nav";
import { LocationMap } from "@/components/location/LocationMap";
import { getSiteStats, getWorks } from "@/lib/data";
import { StatsCounter } from "@/components/main/StatsCounter";
import { MainEffects } from "@/components/main/MainEffects";
import { CoverBg } from "@/components/common/CoverBg";
import { AfterLoad } from "@/components/common/AfterLoad";
import { featuredWorks } from "@/lib/portfolio/featured";
import { STATUS_LABEL, regionLabel, workTitle } from "@/lib/portfolio/format";

export const metadata: Metadata = {
  title: "자연건축",
  description: "철골·판넬, 주거 인테리어, 상업공간 리모델링, 토목·철거, 방수·바닥 공사를 하는 자연건축의 시공실적과 상담 창구를 한곳에 모았습니다.",
};

export default async function Page() {
  const [stats, allWorks] = await Promise.all([getSiteStats(), getWorks()]);
  const works = featuredWorks(allWorks);

  return (
    <main id="container">
      <section className="main-visual">
          <div className="swiper main-visual__slider">
            <div className="swiper-wrapper">
              <div className="swiper-slide">
                <CoverBg className="main-visual__bg" src="/images/portfolio/5842.webp" priority />
              </div>
              <div className="swiper-slide">
                <CoverBg className="main-visual__bg" src="/images/portfolio/5811.webp" defer />
              </div>
              <div className="swiper-slide">
                <CoverBg className="main-visual__bg" src="/images/portfolio/5830.webp" defer />
              </div>
              <div className="swiper-slide">
                <CoverBg className="main-visual__bg" src="/images/portfolio/5783.webp" defer />
              </div>
            </div>
          </div>

          <div className="main-visual__txt inner">
            <p className="main-visual__en">JAYEON CONSTRUCTION</p>
            <h2 className="main-visual__tit">
              <span><em>자연</em>과 사람을</span>
              <span>생각하는 건축</span>
            </h2>
            <p className="main-visual__desc">정성을 다해 공간의 가치를 높입니다.</p>
            <div className="main-visual__btns">
              <Link href="/portfolio" className="btn btn--primary btn--arrow">시공실적 보기</Link>
              <Link href="/contact" className="btn btn--line-white">견적문의</Link>
            </div>
          </div>

          <div className="main-visual__ctrl inner">
            <div className="main-visual__count"><strong className="cur">01</strong> / <span className="total">04</span></div>
            <div className="main-visual__bar"><span></span></div>
          </div>

          <a href="#mainAbout" className="main-visual__scroll">SCROLL</a>
        </section>


        <section className="main-about" id="mainAbout">
          <div className="inner">
            <div className="main-about__txt" data-reveal>
              <div className="sec-tit">
                <span className="sec-tit__en">ABOUT US</span>
                <h3 className="sec-tit__ko">현장에 맞는 시공,<br />실용적인 공간</h3>
              </div>
              <p className="main-about__desc">
                철골 구조물부터 주거 및 상업공간 리모델링, 토목과 바닥 공사까지.<br className="pc-only" />
                자연건축은 현장마다 다른 조건을 꼼꼼히 살피고<br className="pc-only" />
                오래 쓰는 공간을 만듭니다.
              </p>
              <Link href="/company" className="btn btn--line btn--arrow">회사소개</Link>
            </div>
            <div className="main-about__img" data-reveal>
              <div className="main-about__img-big">
                <AfterLoad>
                  <Image src="/images/portfolio/5812.webp" alt="철골 구조물 시공 현장" fill sizes="(max-width: 1024px) 82vw, 40vw" />
                </AfterLoad>
              </div>
              <div className="main-about__img-sm">
                <AfterLoad>
                  <Image src="/images/portfolio/5839_s.webp" alt="주거 인테리어 시공" fill sizes="(max-width: 1024px) 42vw, 20vw" />
                </AfterLoad>
              </div>
            </div>
          </div>
        </section>



        {stats.length > 0 && (
      <section className="main-stats">
          <div className="inner">
            <div className="main-stats__head" data-reveal>
              <h3 className="main-stats__tit">자연건축은 <em>현장에서 증명</em>합니다</h3>
              <p className="main-stats__desc">
                작은 보수부터 철골 구조물까지, 맡은 현장은 끝까지 책임집니다.<br className="pc-only" />
                쌓아온 시공 경험이 다음 현장의 기준이 됩니다.
              </p>
            </div>

            <StatsCounter stats={stats} />
          </div>
        </section>
      )}


        <section className="main-biz">
          <div className="inner">
            <div className="sec-tit sec-tit--white" data-reveal>
              <span className="sec-tit__en">OUR BUSINESS</span>
              <h3 className="sec-tit__ko">사업분야</h3>
            </div>
          </div>

          <ul className="main-biz__list" data-reveal>
            <li className="main-biz__item is-active">
              <Link href="/business#steel">
                <CoverBg className="main-biz__bg" src="/images/portfolio/5812.webp" sizes="(max-width: 1024px) 100vw, 50vw" defer />
                <div className="main-biz__con">
                  <span className="main-biz__num">01</span>
                  <strong className="main-biz__tit">철골 · 판넬 공사</strong>
                  <p className="main-biz__desc">공장, 창고, 근린생활시설 등<br />철골 구조와 판넬 외장 시공</p>
                </div>
              </Link>
            </li>
            <li className="main-biz__item">
              <Link href="/business#residence">
                <CoverBg className="main-biz__bg" src="/images/portfolio/5839.webp" sizes="(max-width: 1024px) 100vw, 50vw" defer />
                <div className="main-biz__con">
                  <span className="main-biz__num">02</span>
                  <strong className="main-biz__tit">주거 인테리어</strong>
                  <p className="main-biz__desc">주방, 욕실, 거실까지<br />생활에 맞춘 주거공간 시공</p>
                </div>
              </Link>
            </li>
            <li className="main-biz__item">
              <Link href="/business#commercial">
                <CoverBg className="main-biz__bg" src="/images/portfolio/5831.webp" sizes="(max-width: 1024px) 100vw, 50vw" defer />
                <div className="main-biz__con">
                  <span className="main-biz__num">03</span>
                  <strong className="main-biz__tit">상업공간 리모델링</strong>
                  <p className="main-biz__desc">매장, 카페, 사무실 등<br />운영에 맞춘 상업공간 리모델링</p>
                </div>
              </Link>
            </li>
            <li className="main-biz__item">
              <Link href="/business#civil">
                <CoverBg className="main-biz__bg" src="/images/portfolio/5873.webp" sizes="(max-width: 1024px) 100vw, 50vw" defer />
                <div className="main-biz__con">
                  <span className="main-biz__num">04</span>
                  <strong className="main-biz__tit">토목 · 철거 공사</strong>
                  <p className="main-biz__desc">기초, 배관, 포장부터<br />철거 및 부지 정리까지</p>
                </div>
              </Link>
            </li>
            <li className="main-biz__item">
              <Link href="/business#floor">
                <CoverBg className="main-biz__bg" src="/images/portfolio/5856.webp" sizes="(max-width: 1024px) 100vw, 50vw" defer />
                <div className="main-biz__con">
                  <span className="main-biz__num">05</span>
                  <strong className="main-biz__tit">방수 · 바닥 공사</strong>
                  <p className="main-biz__desc">옥상 방수, 에폭시 바닥 등<br />내구성을 높이는 마감 공사</p>
                </div>
              </Link>
            </li>
          </ul>
        </section>


        {works.length > 0 && (
      <section className="main-work">
          <div className="inner">
            <div className="main-work__head" data-reveal>
              <div className="sec-tit">
                <span className="sec-tit__en">FEATURED WORKS</span>
                <h3 className="sec-tit__ko">대표 실적</h3>
              </div>
              <div className="main-work__nav">
                <button type="button" className="main-work__prev" aria-label="이전"></button>
                <button type="button" className="main-work__next" aria-label="다음"></button>
              </div>
            </div>

            <div className="swiper main-work__slider" data-reveal>
              <div className="swiper-wrapper">
                {works.map((work) => (
                  <div className="swiper-slide" key={work.id}>
                    <Link href={`/portfolio/${work.id}`}>
                      <div className="main-work__img">
                        <AfterLoad>
                          <Image src={work.images[0]?.thumbUrl ?? work.coverUrl} alt="" fill sizes="(max-width: 768px) 85vw, (max-width: 1280px) 45vw, 30vw" />
                        </AfterLoad>
                      </div>
                      <span className="main-work__cate">{work.categoryLabel}</span>
                      <strong className="main-work__tit">{workTitle(work)}</strong>
                      <span className="main-work__meta">
                        {[work.region ? regionLabel(work.region) : null, work.status === "in_progress" ? STATUS_LABEL.in_progress : work.completedOn?.slice(0, 4)]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </Link>
                  </div>
                ))}
              </div>
            </div>

            <div className="main-work__more" data-reveal>
              <Link href="/portfolio" className="btn btn--line btn--arrow">전체 실적 보기</Link>
            </div>
          </div>
        </section>
      )}


        <section className="main-process">
          <div className="inner">
            <div className="sec-tit sec-tit--center" data-reveal>
              <span className="sec-tit__en">PROCESS</span>
              <h3 className="sec-tit__ko">공사 진행 과정</h3>
            </div>
            <ol className="main-process__list">
              <li data-reveal>
                <span className="main-process__step">STEP 01</span>
                <strong>상담 및 현장 확인</strong>
                <p>전화 상담 후 직접 현장을 방문해<br />상태와 조건을 확인합니다.</p>
              </li>
              <li data-reveal>
                <span className="main-process__step">STEP 02</span>
                <strong>견적 및 공사 협의</strong>
                <p>공사 범위와 일정, 비용을<br />투명하게 안내해 드립니다.</p>
              </li>
              <li data-reveal>
                <span className="main-process__step">STEP 03</span>
                <strong>시공 진행</strong>
                <p>협의한 내용대로<br />책임지고 시공합니다.</p>
              </li>
              <li data-reveal>
                <span className="main-process__step">STEP 04</span>
                <strong>완료 확인</strong>
                <p>고객과 함께 마감 상태를<br />꼼꼼히 확인합니다.</p>
              </li>
            </ol>
          </div>
        </section>


        <section className="main-contact">
          <CoverBg className="main-contact__bg" src="/images/portfolio/5795.webp" defer />
          <div className="inner" data-reveal>
            <p className="main-contact__en">CONTACT US</p>
            <h3 className="main-contact__tit">공사 상담이 필요하신가요?</h3>
            <p className="main-contact__desc">현장 확인 후 정확한 견적을 안내해 드립니다.</p>

            <div className="main-contact__btns">
              <a href={telHref(SITE.phone)} className="main-contact__tel">
                <span>전화 상담</span>{SITE.phone}
              </a>
              <Link href="/contact" className="btn btn--primary btn--arrow">온라인 견적문의</Link>
            </div>
          </div>
        </section>

        <LocationMap />

      <MainEffects />
    </main>
  );
}

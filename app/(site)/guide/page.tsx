import { SubVisualBg } from "@/components/common/SubVisualBg";
import Link from "next/link";
import type { Metadata } from "next";
import { SITE } from "@/lib/site";
import { telHref } from "@/components/layout/nav";
import { AnchorTabs } from "@/components/common/AnchorTabs";

export const metadata: Metadata = {
  title: "시공안내",
  description: "상담 접수부터 완료 확인까지의 공사 진행 절차와 상담 전 준비사항을 안내합니다.",
};

export default function Page() {
  return (
    <main id="container">
      <section className="sub-visual">
          <SubVisualBg src="/images/portfolio/5838.webp" />
          <div className="sub-visual__txt">
            <p className="sub-visual__en">GUIDE</p>
            <h2 className="sub-visual__tit">시공안내</h2>
          </div>
        </section>

        <nav className="sub-tab sub-tab--sticky guide-tab" aria-label="시공안내 바로가기">
          <ul>
            <li><a href="#process" className="is-active">공사 진행 절차</a></li>
            <li><a href="#prepare">상담 전 준비사항</a></li>
          </ul>
        </nav>


        <section className="guide-process sub-con" id="process">
          <div className="inner">
            <div className="sec-tit sec-tit--center" data-reveal>
              <span className="sec-tit__en">PROCESS</span>
              <h3 className="sec-tit__ko">공사 진행 절차</h3>
              <p className="sec-tit__desc">상담부터 완료 확인까지, 모든 과정을 투명하게 진행합니다.</p>
            </div>

            <ol className="guide-process__list">
              <li data-reveal>
                <span className="guide-process__num">01</span>
                <strong>상담 접수</strong>
                <p>전화 또는 온라인 견적문의로<br />공사 내용을 알려주세요.</p>
              </li>
              <li data-reveal>
                <span className="guide-process__num">02</span>
                <strong>현장 방문</strong>
                <p>직접 현장을 방문해<br />상태와 조건을 확인합니다.</p>
                <Link href="/contact/visit" className="guide-process__link">
                  방문 예약하기
                </Link>
              </li>
              <li data-reveal>
                <span className="guide-process__num">03</span>
                <strong>견적 안내</strong>
                <p>공사 범위와 일정, 비용을<br />투명하게 안내해 드립니다.</p>
              </li>
              <li data-reveal>
                <span className="guide-process__num">04</span>
                <strong>계약 · 일정 확정</strong>
                <p>협의한 내용으로 계약하고<br />착공 일정을 정합니다.</p>
              </li>
              <li data-reveal>
                <span className="guide-process__num">05</span>
                <strong>시공 진행</strong>
                <p>협의한 내용대로<br />책임지고 시공합니다.</p>
              </li>
              <li data-reveal>
                <span className="guide-process__num">06</span>
                <strong>완료 확인</strong>
                <p>고객과 함께 마감 상태를<br />꼼꼼히 확인합니다.</p>
              </li>
            </ol>
          </div>
        </section>


        <section className="guide-prepare" id="prepare">
          <div className="inner">
            <div className="sec-tit sec-tit--center" data-reveal>
              <span className="sec-tit__en">CHECK LIST</span>
              <h3 className="sec-tit__ko">상담 전 준비사항</h3>
              <p className="sec-tit__desc">아래 내용을 미리 준비해 주시면 더 정확하고 빠른 상담이 가능합니다.</p>
            </div>

            <ul className="guide-prepare__list">
              <li data-reveal>
                <strong>현장 사진</strong>
                <p>전체 모습과 공사가 필요한 부분을 함께 찍어 주세요.</p>
              </li>
              <li data-reveal>
                <strong>대략적인 면적 · 규모</strong>
                <p>평수나 가로 · 세로 길이 등 알고 계신 만큼만 알려 주셔도 됩니다.</p>
              </li>
              <li data-reveal>
                <strong>현장 주소</strong>
                <p>현장 방문과 이동 경로 확인을 위해 필요합니다.</p>
              </li>
              <li data-reveal>
                <strong>희망 공사 시기</strong>
                <p>원하시는 착공 시기나 완료되어야 하는 날짜가 있다면 알려 주세요.</p>
              </li>
              <li data-reveal>
                <strong>예산 범위</strong>
                <p>예산에 맞춰 공사 방법과 자재를 함께 고민해 드립니다.</p>
              </li>
            </ul>

            <div className="guide-cta" data-reveal>
              <div className="guide-cta__txt">
                <strong>준비가 되셨다면 편하게 문의해 주세요.</strong>
                <p>정리가 덜 되어도 괜찮습니다. 상담하면서 함께 정리해 드립니다.</p>
              </div>
              <div className="guide-cta__btns">
                <a href={telHref(SITE.phone)} className="btn btn--line">{SITE.phone}</a>
                <Link href="/contact" className="btn btn--primary btn--arrow">온라인 견적문의</Link>
              </div>
            </div>
          </div>
        </section>

      <AnchorTabs tabSelector=".guide-tab a" sectionSelector=".guide-process, .guide-prepare" />
    </main>
  );
}

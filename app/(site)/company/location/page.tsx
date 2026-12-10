import { SubVisualBg } from "@/components/common/SubVisualBg";
import Link from "next/link";
import type { Metadata } from "next";
import { LocationMap } from "@/components/location/LocationMap";

export const metadata: Metadata = {
  title: "오시는 길",
  description: "자연건축 사무실의 주소와 연락처를 지도와 함께 안내합니다.",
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
            <li><Link href="/company">인사말 · 비전</Link></li>
            <li><Link href="/company/location" className="is-active">오시는 길</Link></li>
          </ul>
        </nav>

        <LocationMap />

    </main>
  );
}

import { SubVisualBg } from "@/components/common/SubVisualBg";
import type { Metadata } from "next";
import { Suspense } from "react";
import { getCategories, getWorks } from "@/lib/data";
import { parseCategory } from "@/lib/portfolio/category";
import { PortfolioList } from "@/components/portfolio/PortfolioList";

export const metadata: Metadata = {
  title: "시공실적",
  description: "자연건축이 시공한 현장을 공사 분야별로 사진과 함께 볼 수 있습니다.",
};

async function Portfolio({ searchParams }: { searchParams: PageProps<"/portfolio">["searchParams"] }) {
  const [works, categories, { cat }] = await Promise.all([getWorks(), getCategories(), searchParams]);
  const initialCategory = parseCategory(cat, categories.map((c) => c.slug));
  return <PortfolioList key={initialCategory} works={works} categories={categories} initialCategory={initialCategory} />;
}

export default function Page({ searchParams }: PageProps<"/portfolio">) {
  return (
    <main id="container">
      <section className="sub-visual">
        <SubVisualBg src="/images/portfolio/5817.webp" />
        <div className="sub-visual__txt">
          <p className="sub-visual__en">PORTFOLIO</p>
          <h2 className="sub-visual__tit">시공실적</h2>
        </div>
      </section>
      <Suspense fallback={<section className="work sub-con" aria-busy="true"></section>}>
        <Portfolio searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

export type NavItem = { label: string; href: string; children: { label: string; href: string }[] };

export const NAV: NavItem[] = [
  {
    label: "회사소개",
    href: "/company",
    children: [
      { label: "인사말 · 비전", href: "/company" },
      { label: "오시는 길", href: "/company/location" },
    ],
  },
  {
    label: "사업분야",
    href: "/business",
    children: [
      { label: "철골 · 판넬", href: "/business#steel" },
      { label: "주거 인테리어", href: "/business#residence" },
      { label: "상업공간 리모델링", href: "/business#commercial" },
      { label: "토목 · 철거", href: "/business#civil" },
      { label: "방수 · 바닥", href: "/business#floor" },
    ],
  },
  {
    label: "시공실적",
    href: "/portfolio",
    children: [
      { label: "전체 실적", href: "/portfolio" },
      { label: "철골 · 판넬", href: "/portfolio?cat=steel" },
      { label: "주거 · 인테리어", href: "/portfolio?cat=residence" },
      { label: "상업공간", href: "/portfolio?cat=commercial" },
      { label: "토목 · 철거", href: "/portfolio?cat=civil" },
      { label: "방수 · 바닥", href: "/portfolio?cat=floor" },
    ],
  },
  {
    label: "시공안내",
    href: "/guide",
    children: [
      { label: "공사 진행 절차", href: "/guide#process" },
      { label: "상담 전 준비사항", href: "/guide#prepare" },
    ],
  },
  {
    label: "고객지원",
    href: "/contact",
    children: [
      { label: "견적문의", href: "/contact" },
      { label: "방문 예약", href: "/contact/visit" },
      { label: "자주 묻는 질문", href: "/contact/faq" },
    ],
  },
];

export const telHref = (phone: string) => `tel:${phone.replace(/\D/g, "")}`;

import type { Lang } from "@/lib/i18n/lang";

type NavLink = { label: string; en: string; href: string };
export type NavItem = NavLink & { children: NavLink[] };

/** Menu label in the chosen chrome language. */
export const navLabel = (link: NavLink, lang: Lang) => (lang === "en" ? link.en : link.label);

export const NAV: NavItem[] = [
  {
    label: "회사소개",
    en: "Company",
    href: "/company",
    children: [
      { label: "인사말 · 비전", en: "Greeting · Vision", href: "/company" },
      { label: "오시는 길", en: "Location", href: "/company/location" },
    ],
  },
  {
    label: "사업분야",
    en: "Business",
    href: "/business",
    children: [
      { label: "철골 · 판넬", en: "Steel · Panel", href: "/business#steel" },
      { label: "주거 인테리어", en: "Residential", href: "/business#residence" },
      { label: "상업공간 리모델링", en: "Commercial", href: "/business#commercial" },
      { label: "토목 · 철거", en: "Civil · Demolition", href: "/business#civil" },
      { label: "방수 · 바닥", en: "Waterproof · Floor", href: "/business#floor" },
    ],
  },
  {
    label: "시공실적",
    en: "Portfolio",
    href: "/portfolio",
    children: [
      { label: "전체 실적", en: "All Projects", href: "/portfolio" },
      { label: "철골 · 판넬", en: "Steel · Panel", href: "/portfolio?cat=steel" },
      { label: "주거 · 인테리어", en: "Residential", href: "/portfolio?cat=residence" },
      { label: "상업공간", en: "Commercial", href: "/portfolio?cat=commercial" },
      { label: "토목 · 철거", en: "Civil · Demolition", href: "/portfolio?cat=civil" },
      { label: "방수 · 바닥", en: "Waterproof · Floor", href: "/portfolio?cat=floor" },
    ],
  },
  {
    label: "시공안내",
    en: "Guide",
    href: "/guide",
    children: [
      { label: "공사 진행 절차", en: "Process", href: "/guide#process" },
      { label: "상담 전 준비사항", en: "Before You Ask", href: "/guide#prepare" },
    ],
  },
  {
    label: "고객지원",
    en: "Support",
    href: "/contact",
    children: [
      { label: "견적문의", en: "Get a Quote", href: "/contact" },
      { label: "방문 예약", en: "Book a Visit", href: "/contact/visit" },
      { label: "자주 묻는 질문", en: "FAQ", href: "/contact/faq" },
    ],
  },
];

export const telHref = (phone: string) => `tel:${phone.replace(/\D/g, "")}`;

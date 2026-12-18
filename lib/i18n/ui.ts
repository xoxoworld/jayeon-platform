import type { Lang } from "./lang";

/** Strings for the shared site chrome. Keys are the same in both languages. */
export const UI = {
  ko: {
    siteName: "자연건축",
    mainMenu: "주메뉴",
    mobileMenu: "모바일 메뉴",
    openMenu: "전체메뉴 열기",
    closeMenu: "전체메뉴 닫기",
    callConsult: "전화상담",
    langGroup: "언어 선택",
    footerCompany: "상호",
    footerDemo: "포트폴리오 데모",
    footerAddress: "주소",
    toTop: "맨 위로",
    quickContact: "빠른 상담",
    call: "전화",
    quote: "견적문의",
    visit: "방문예약",
  },
  en: {
    siteName: "JAYEON CONSTRUCTION",
    mainMenu: "Main menu",
    mobileMenu: "Mobile menu",
    openMenu: "Open menu",
    closeMenu: "Close menu",
    callConsult: "Call us",
    langGroup: "Language",
    footerCompany: "Company",
    footerDemo: "portfolio demo",
    footerAddress: "Address",
    toTop: "Back to top",
    quickContact: "Quick contact",
    call: "Call",
    quote: "Get a quote",
    visit: "Book a visit",
  },
} as const satisfies Record<Lang, Record<string, string>>;

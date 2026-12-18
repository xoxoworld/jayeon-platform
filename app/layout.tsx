import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import { SITE } from "@/lib/site";
import { SITE_URL } from "@/lib/siteUrl";
import { REVEAL_BOOT_SCRIPT } from "@/components/motion/MotionProvider";
import { LANG_BOOT_SCRIPT } from "@/lib/i18n/boot";
import "@/styles/style.scss";

// Self-hosted by next/font: no request to Google and no render-blocking font CSS.
const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
  variable: "--font-montserrat",
});

const PRETENDARD_CSS =
  "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css";
// Pretendard (Korean, split into many unicode-range files) stays on the CDN but must not block the
// first paint: the link starts as media="print" and is switched to "all" once it has loaded.
const PRETENDARD_SWAP_SCRIPT =
  "(function(){var l=document.getElementById('pretendard-css');if(!l)return;function on(){l.media='all'}if(l.sheet)on();else l.addEventListener('load',on)})();";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE.name, template: `%s | ${SITE.name}` },
  description: `${SITE.name} — 포트폴리오 데모`,
  icons: { icon: "/images/common/favicon.png" },
  openGraph: { siteName: SITE.name, locale: "ko_KR", type: "website" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={montserrat.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: REVEAL_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: LANG_BOOT_SCRIPT }} />
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="" />
        <link id="pretendard-css" rel="stylesheet" href={PRETENDARD_CSS} media="print" />
        <script dangerouslySetInnerHTML={{ __html: PRETENDARD_SWAP_SCRIPT }} />
        <noscript>
          <link rel="stylesheet" href={PRETENDARD_CSS} />
        </noscript>
      </head>
      <body>{children}</body>
    </html>
  );
}

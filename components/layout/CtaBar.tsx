"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SITE } from "@/lib/site";
import { useLang } from "@/lib/i18n/lang";
import { UI } from "@/lib/i18n/ui";
import { telHref } from "./nav";

/** Mobile/tablet bottom bar: call, quote, visit booking. Hidden on desktop by CSS. Public site only. */
export function CtaBar() {
  const pathname = usePathname();
  const t = UI[useLang()];
  const current = (href: string) => (pathname === href ? "page" : undefined);
  return (
    <nav className="cta-bar" aria-label={t.quickContact}>
      <a href={telHref(SITE.phone)} className="cta-bar__item cta-bar__item--tel">{t.call}</a>
      <Link href="/contact" className="cta-bar__item" aria-current={current("/contact")}>{t.quote}</Link>
      <Link href="/contact/visit" className="cta-bar__item cta-bar__item--main" aria-current={current("/contact/visit")}>
        {t.visit}
      </Link>
    </nav>
  );
}

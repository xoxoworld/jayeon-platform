"use client";

import Link from "next/link";
import { SITE } from "@/lib/site";
import { useLang } from "@/lib/i18n/lang";
import { UI } from "@/lib/i18n/ui";
import { NAV, navLabel, telHref } from "./nav";
import { QuickMenu } from "./QuickMenu";
import { CtaBar } from "./CtaBar";

export function Footer() {
  const lang = useLang();
  const t = UI[lang];
  return (
    <>
      <footer className="footer">
        <div className="inner">
          <div className="footer__top">
            <img src="/images/common/logo-white.webp" alt={t.siteName} className="footer__logo" width={140} height={40} />
            <ul className="footer__menu">
              {NAV.map((item) => (
                <li key={item.href}>
                  <Link href={item.href}>{navLabel(item, lang)}</Link>
                </li>
              ))}
            </ul>
          </div>
          <address className="footer__info">
            <span>
              {t.footerCompany} : {t.siteName} ({t.footerDemo})
            </span>
            <span>
              {t.footerAddress} : {SITE.address}
            </span>
            <span>
              TEL : <a href={telHref(SITE.phone)}>{SITE.phone}</a>
            </span>
            <span>
              E-mail : <a href={`mailto:${SITE.email}`}>{SITE.email}</a>
            </span>
          </address>
          <p className="footer__copy">COPYRIGHT &copy; JAYEON CONSTRUCTION. ALL RIGHTS RESERVED.</p>
        </div>
      </footer>
      <QuickMenu />
      <CtaBar />
    </>
  );
}

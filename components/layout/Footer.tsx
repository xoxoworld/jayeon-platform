import Link from "next/link";
import { SITE } from "@/lib/site";
import { NAV, telHref } from "./nav";
import { QuickMenu } from "./QuickMenu";
import { CtaBar } from "./CtaBar";

export function Footer() {
  return (
    <>
      <footer className="footer">
        <div className="inner">
          <div className="footer__top">
            <img src="/images/common/logo-white.webp" alt={SITE.name} className="footer__logo" width={140} height={40} />
            <ul className="footer__menu">
              {NAV.map((item) => (
                <li key={item.href}>
                  <Link href={item.href}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </div>
          <address className="footer__info">
            <span>상호 : {SITE.name} (포트폴리오 데모)</span>
            <span>주소 : {SITE.address}</span>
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

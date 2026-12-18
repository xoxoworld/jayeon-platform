"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { SITE } from "@/lib/site";
import { useLenis, useScrollY } from "@/components/motion/MotionProvider";
import { useLang } from "@/lib/i18n/lang";
import { UI } from "@/lib/i18n/ui";
import { LangSwitch } from "./LangSwitch";
import { NAV, navLabel, telHref } from "./nav";

export function Header() {
  const lenis = useLenis();
  const lang = useLang();
  const t = UI[lang];
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [dropdown, setDropdown] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openDep1, setOpenDep1] = useState<number | null>(null);
  const lastY = useRef(0);
  const menuOpenRef = useRef(false);
  const gnbRef = useRef<HTMLElement>(null);

  const onScroll = useCallback((y: number) => {
    setScrolled(y > 50);
    if (!menuOpenRef.current) setHidden(y > lastY.current && y > 300);
    lastY.current = y;
  }, []);
  useScrollY(onScroll);

  const toggleMenu = useCallback((open: boolean) => {
    menuOpenRef.current = open;
    setMenuOpen(open);
  }, []);

  // Any route change closes the menu — including browser back/forward,
  // which never passes through the menu links' onClick.
  const pathname = usePathname();
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMenuOpen(false);
    setOpenDep1(null);
  }

  // Scroll lock follows the menu state.
  useEffect(() => {
    menuOpenRef.current = menuOpen;
    if (!menuOpen) {
      document.body.classList.remove("is-lock");
      lenis?.start();
      return;
    }
    document.body.classList.add("is-lock");
    lenis?.stop();
  }, [menuOpen, lenis]);

  // Close on Escape and when the viewport becomes desktop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && menuOpenRef.current) toggleMenu(false);
    };
    const mq = window.matchMedia("(min-width: 1025px)");
    const onMq = (e: MediaQueryListEvent) => e.matches && toggleMenu(false);
    window.addEventListener("keydown", onKey);
    mq.addEventListener("change", onMq);
    return () => {
      window.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onMq);
    };
  }, [toggleMenu]);

  const cls = [
    "header",
    scrolled && "is-scroll",
    hidden && "is-hide",
    dropdown && "is-open",
    menuOpen && "is-white",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      <header className={cls} id="header" onMouseLeave={() => setDropdown(false)}>
        <div className="header__inner">
          <h1 className="header__logo">
            <Link href="/">
              <img src="/images/common/logo-white.webp" alt={t.siteName} className="logo-white" width={160} height={45} />
              <img src="/images/common/logo.webp" alt="" className="logo-color" aria-hidden="true" width={160} height={45} />
            </Link>
          </h1>

          <nav
            className="gnb"
            aria-label={t.mainMenu}
            ref={gnbRef}
            onMouseEnter={() => setDropdown(true)}
            onFocus={() => setDropdown(true)}
            onBlur={(e) => {
              if (!gnbRef.current?.contains(e.relatedTarget as Node)) setDropdown(false);
            }}
          >
            <ul className="gnb__list">
              {NAV.map((item) => (
                <li className="gnb__item" key={item.href}>
                  <Link href={item.href} className="gnb__link">
                    {navLabel(item, lang)}
                  </Link>
                  <ul className="gnb__sub">
                    {item.children.map((c) => (
                      <li key={c.href}>
                        <Link href={c.href}>{navLabel(c, lang)}</Link>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </nav>

          <div className="header__util">
            <LangSwitch className="header__lang" />
            <button
              type="button"
              className={`btn-menu${menuOpen ? " is-active" : ""}`}
              aria-label={menuOpen ? t.closeMenu : t.openMenu}
              aria-expanded={menuOpen}
              aria-controls="mMenu"
              onClick={() => toggleMenu(!menuOpen)}
            >
              <span></span>
              <span></span>
              <span></span>
            </button>
          </div>
        </div>
        <div className="header__bg"></div>
      </header>

      <div className={`m-menu${menuOpen ? " is-open" : ""}`} id="mMenu" aria-hidden={!menuOpen}>
        <nav className="m-menu__nav" aria-label={t.mobileMenu}>
          <ul>
            {NAV.map((item, i) => (
              <li key={item.href}>
                <button
                  type="button"
                  className={`m-menu__dep1${openDep1 === i ? " is-active" : ""}`}
                  aria-expanded={openDep1 === i}
                  onClick={() => setOpenDep1(openDep1 === i ? null : i)}
                >
                  {navLabel(item, lang)}
                </button>
                <ul className="m-menu__dep2" style={{ display: openDep1 === i ? "block" : "none" }}>
                  {item.children.map((c) => (
                    <li key={c.href}>
                      <Link href={c.href} onClick={() => toggleMenu(false)}>
                        {navLabel(c, lang)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </nav>
        <div className="m-menu__info">
          <a href={telHref(SITE.phone)} className="m-menu__call">
            {lang === "en" ? `${t.callConsult} ${SITE.phone}` : `${SITE.phone} ${t.callConsult}`}
          </a>
          <p>{SITE.address}</p>
        </div>
      </div>
    </>
  );
}

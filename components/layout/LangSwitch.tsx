"use client";

import { setLang, useLang, type Lang } from "@/lib/i18n/lang";
import { UI } from "@/lib/i18n/ui";

const OPTIONS: { lang: Lang; label: string; name: string }[] = [
  { lang: "ko", label: "KR", name: "한국어" },
  { lang: "en", label: "EN", name: "English" },
];

/** KR | EN toggle for the site chrome. */
export function LangSwitch({ className = "" }: { className?: string }) {
  const lang = useLang();
  return (
    <div className={`lang-switch ${className}`.trim()} role="group" aria-label={UI[lang].langGroup}>
      {OPTIONS.map((o) => (
        <button
          key={o.lang}
          type="button"
          lang={o.lang}
          className="lang-switch__btn"
          aria-pressed={lang === o.lang}
          aria-label={o.name}
          onClick={() => setLang(o.lang)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("@/components/motion/MotionProvider", () => ({ useLenis: () => null, useScrollY: () => {} }));

import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { LANG_KEY, setLang } from "@/lib/i18n/lang";

beforeEach(() => {
  localStorage.clear();
  document.documentElement.lang = "ko";
});
afterEach(cleanup);

describe("KR / EN switch", () => {
  it("replaces the demo phone number in the header bar", () => {
    const { container } = render(<Header />);
    const util = container.querySelector(".header__util")!;
    expect(util.textContent).not.toContain("000-0000-0000");
    expect(within(util as HTMLElement).getByRole("group", { name: "언어 선택" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "한국어" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("switches header and footer to English, remembers it, and sets <html lang>", () => {
    render(
      <>
        <Header />
        <Footer />
      </>,
    );
    act(() => screen.getByRole("button", { name: "English" }).click());

    expect(screen.getByRole("button", { name: "English" }).getAttribute("aria-pressed")).toBe("true");
    const gnb = screen.getByRole("navigation", { name: "Main menu" });
    expect(within(gnb).getByRole("link", { name: "Company" }).getAttribute("href")).toBe("/company");
    expect(within(gnb).getByRole("link", { name: "Get a Quote" }).getAttribute("href")).toBe("/contact");
    expect(screen.getByRole("navigation", { name: "Quick contact" })).toBeTruthy();
    expect(document.querySelector(".footer__info")!.textContent).toContain("Address : ");
    expect(localStorage.getItem(LANG_KEY)).toBe("en");
    expect(document.documentElement.lang).toBe("en");

    act(() => screen.getByRole("button", { name: "한국어" }).click());
    expect(within(screen.getByRole("navigation", { name: "주메뉴" })).getByRole("link", { name: "회사소개" })).toBeTruthy();
    expect(document.documentElement.lang).toBe("ko");
  });

  it("starts in English when that was chosen before", () => {
    setLang("en");
    render(<Header />);
    expect(screen.getByRole("navigation", { name: "Main menu" })).toBeTruthy();
  });
});

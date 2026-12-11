import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ usePathname: () => "/contact/visit" }));

import { CtaBar } from "@/components/layout/CtaBar";

afterEach(cleanup);

describe("CtaBar", () => {
  it("offers call, quote and visit booking, marking the current page", () => {
    render(<CtaBar />);
    const nav = screen.getByRole("navigation", { name: "빠른 상담" });
    expect(nav.className).toContain("cta-bar");
    const call = screen.getByRole("link", { name: "전화" });
    const quote = screen.getByRole("link", { name: "견적문의" });
    const visit = screen.getByRole("link", { name: "방문예약" });
    expect(call.getAttribute("href")).toBe("tel:00000000000");
    expect(quote.getAttribute("href")).toBe("/contact");
    expect(visit.getAttribute("href")).toBe("/contact/visit");
    expect(visit.getAttribute("aria-current")).toBe("page");
    expect(quote.getAttribute("aria-current")).toBeNull();
  });
});

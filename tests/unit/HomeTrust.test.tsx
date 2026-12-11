import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Faq, Work } from "@/lib/data/types";
import { TESTIMONIALS } from "@/lib/content/trust";
import { Testimonials } from "@/components/home/Testimonials";
import { FaqPreview } from "@/components/home/FaqPreview";
import { RegionSummary } from "@/components/home/RegionSummary";
import { QuickCta } from "@/components/home/QuickCta";
import { PartnerStrip } from "@/components/home/PartnerStrip";
import { CtaBar } from "@/components/layout/CtaBar";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

afterEach(cleanup);

function make(over: Partial<Work> & { id: number }): Work {
  return {
    category: "steel", categoryLabel: "철골", title: null, coverUrl: "", images: [],
    region: null, status: "completed", startedOn: null, completedOn: null,
    scale: null, clientType: null, summary: null, isFeatured: false, ...over,
  };
}

describe("Testimonials", () => {
  it("links a card only when a matching work exists, and marks the section as demo", () => {
    const t = TESTIMONIALS[0]!;
    const region = { code: t.regionCode, sido: "경기", name: "x", lat: 0, lng: 0 };
    const { container } = render(<Testimonials works={[make({ id: 77, category: t.category, region })]} />);
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]!.getAttribute("href")).toBe("/portfolio/77");
    expect(container.querySelectorAll(".testimonials__item")).toHaveLength(TESTIMONIALS.length);
    expect(container.querySelector("section[data-demo] .demo-badge")?.textContent).toBe("데모 데이터");
  });
});

describe("FaqPreview", () => {
  it("renders nothing without faqs", () => {
    const { container } = render(<FaqPreview faqs={[]} />);
    expect(container.innerHTML).toBe("");
  });

  it("shows at most four questions and links to the full list", () => {
    const faqs: Faq[] = Array.from({ length: 6 }, (_, i) => ({ id: i, question: `질문${i}`, answer: `답${i}` }));
    const { container } = render(<FaqPreview faqs={faqs} />);
    expect(container.querySelectorAll("details summary")).toHaveLength(4);
    expect(screen.getByRole("link", { name: "자주 묻는 질문 전체 보기" }).getAttribute("href")).toBe("/contact/faq");
  });
});

describe("RegionSummary", () => {
  it("renders nothing when no work has a region", () => {
    const { container } = render(<RegionSummary works={[make({ id: 1 })]} />);
    expect(container.innerHTML).toBe("");
  });

  it("shows the region count and links to the map view", () => {
    const region = { code: "gg-suwon", sido: "경기", name: "수원시", lat: 0, lng: 0 };
    render(<RegionSummary works={[make({ id: 1, region }), make({ id: 2, region })]} />);
    expect(screen.getByText(/1개 시 · 군 · 구/)).toBeTruthy();
    expect(screen.getByText("경기 수원시")).toBeTruthy();
    expect(screen.getByRole("link", { name: /지도에서 보기/ }).getAttribute("href")).toBe("/portfolio?view=map");
  });
});

describe("QuickCta", () => {
  it("links to the quote form, visit booking and the phone", () => {
    render(<QuickCta />);
    expect(screen.getByRole("link", { name: /견적문의/ }).getAttribute("href")).toBe("/contact");
    expect(screen.getByRole("link", { name: /방문예약/ }).getAttribute("href")).toBe("/contact/visit");
    expect(screen.getByRole("link", { name: /전화 상담/ }).getAttribute("href")).toBe("tel:00000000000");
  });
});

describe("accessibility follow-ups", () => {
  it("a linked testimonial keeps its quote in the link name", () => {
    const t = TESTIMONIALS[0]!;
    const region = { code: t.regionCode, sido: "경기", name: "x", lat: 0, lng: 0 };
    render(<Testimonials works={[make({ id: 77, category: t.category, region })]} />);
    const link = screen.getByRole("link");
    expect(link.getAttribute("aria-label")).toBeNull();
    expect(link.textContent).toContain(t.quote);
    expect(link.textContent).toContain(t.who);
  });

  it("the partner marquee can be paused and resumed with a button", () => {
    const { container } = render(<PartnerStrip />);
    const button = screen.getByRole("button", { name: "협력사 목록 흐름 멈춤" });
    const track = container.querySelector(".partner-strip__track")!;
    expect(button.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(button);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(track.classList.contains("is-paused")).toBe(true);
    fireEvent.click(button);
    expect(track.classList.contains("is-paused")).toBe(false);
  });

  it("the hero contact strip and the bottom bar have different landmark names", () => {
    render(<><QuickCta /><CtaBar /></>);
    const names = [...document.querySelectorAll("section[aria-label], nav[aria-label]")].map((e) => e.getAttribute("aria-label"));
    expect(new Set(names).size).toBe(names.length);
    expect(screen.getByRole("region", { name: "상담 방법 선택" })).toBeTruthy();
  });
});

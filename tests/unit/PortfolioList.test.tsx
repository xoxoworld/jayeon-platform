import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Work } from "@/lib/data/types";
import { DEFAULT_FILTERS } from "@/lib/portfolio/filters";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => "/portfolio",
}));

import { PortfolioList } from "@/components/portfolio/PortfolioList";

const categories = [{ slug: "steel", label: "철골 · 판넬" }];

function work(id: number, over: Partial<Work> = {}): Work {
  return {
    id,
    category: "steel",
    categoryLabel: "철골 · 판넬",
    title: `현장 ${id}`,
    coverUrl: "/c.jpg",
    images: [],
    region: null,
    status: "completed",
    startedOn: null,
    completedOn: "2024-05-01",
    scale: null,
    clientType: null,
    summary: null,
    isFeatured: false,
    ...over,
  } as Work;
}

const works = [
  work(1, { title: "수원 공장", region: { code: "41110", sido: "경기", name: "수원", lat: 0, lng: 0 } }),
  work(2, { title: "평택 창고" }),
  work(3, { title: "화성 물류", status: "in_progress", completedOn: null }),
];

function setup() {
  return render(<PortfolioList works={works} categories={categories} regions={[]} initial={DEFAULT_FILTERS} />);
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("PortfolioList", () => {
  it("shows an empty message and a reset button when there are no works", () => {
    render(<PortfolioList works={[]} categories={categories} regions={[]} initial={DEFAULT_FILTERS} />);
    expect(screen.getByText("조건에 맞는 실적이 없습니다")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "더보기 +" })).toBeNull();
  });

  it("filters by search text after the debounce and writes ?q= to the URL", () => {
    vi.useFakeTimers();
    const spy = vi.spyOn(window.history, "replaceState");
    setup();
    expect(document.querySelector(".work__count strong")?.textContent).toBe("3");
    fireEvent.change(screen.getByRole("searchbox", { name: "실적 검색" }), { target: { value: "수원" } });
    act(() => void vi.advanceTimersByTime(250));
    expect(document.querySelector(".work__count strong")?.textContent).toBe("1");
    const url = String(spy.mock.calls.at(-1)?.[2]);
    expect(url).toContain("q=");
    expect(url.startsWith("/portfolio")).toBe(true);
  });

  it("resets to all works from the empty state", () => {
    vi.useFakeTimers();
    setup();
    fireEvent.change(screen.getByRole("searchbox", { name: "실적 검색" }), { target: { value: "없는검색어" } });
    act(() => void vi.advanceTimersByTime(250));
    expect(screen.getByText("조건에 맞는 실적이 없습니다")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "필터 초기화" }));
    expect(document.querySelector(".work__count strong")?.textContent).toBe("3");
    expect((screen.getByRole("searchbox", { name: "실적 검색" }) as HTMLInputElement).value).toBe("");
  });

  it("filters by status buttons with aria-pressed", () => {
    setup();
    const btn = screen.getByRole("button", { name: "진행중" });
    fireEvent.click(btn);
    expect(btn.getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector(".work__count strong")?.textContent).toBe("1");
  });

  it("links each card to its detail page", () => {
    setup();
    const link = screen.getByRole("link", { name: /수원 공장/ });
    expect(link.getAttribute("href")).toBe("/portfolio/1");
  });

  it("writes the URL once per change (not from a state updater) and keeps the last choice", () => {
    vi.useFakeTimers();
    const spy = vi.spyOn(window.history, "replaceState");
    render(
      <StrictMode>
        <PortfolioList works={works} categories={categories} regions={[]} initial={DEFAULT_FILTERS} />
      </StrictMode>,
    );
    fireEvent.click(screen.getByRole("button", { name: "진행중" }));
    expect(spy).toHaveBeenCalledTimes(1);
    // Debounced q lands after a status change: it must merge, not overwrite status.
    fireEvent.change(screen.getByRole("searchbox", { name: "실적 검색" }), { target: { value: "화성" } });
    fireEvent.click(screen.getByRole("tab", { name: "철골 · 판넬" }));
    expect(spy).toHaveBeenCalledTimes(2);
    act(() => void vi.advanceTimersByTime(250));
    expect(spy).toHaveBeenCalledTimes(3);
    const url = String(spy.mock.calls.at(-1)?.[2]);
    expect(url).toContain("status=in_progress");
    expect(url).toContain("cat=steel");
    expect(url).toContain("q=");
    expect(document.querySelector(".work__count strong")?.textContent).toBe("1");
  });
});

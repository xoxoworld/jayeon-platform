import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => "/portfolio",
}));

import { PortfolioList } from "@/components/portfolio/PortfolioList";

describe("PortfolioList", () => {
  it("shows an empty message and no load-more button when there are no works", () => {
    render(<PortfolioList works={[]} categories={[{ slug: "steel", label: "철골 · 판넬" }]} initialCategory="all" />);
    expect(screen.getByText("등록된 시공실적이 없습니다.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "더보기 +" })).toBeNull();
  });
});

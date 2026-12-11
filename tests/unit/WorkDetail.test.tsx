import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { Work } from "@/lib/data/types";

vi.mock("@/components/portfolio/WorkViewer", () => ({
  WorkViewer: ({ images, index }: { images: unknown[]; index: number }) => (
    <div role="dialog" data-count={images.length} data-index={index} />
  ),
}));

import { WorkDetail } from "@/components/portfolio/WorkDetail";

const img = (n: number) => ({ url: `/p${n}.jpg`, thumbUrl: `/t${n}.jpg` });

function work(over: Partial<Work> = {}): Work {
  return {
    id: 7,
    category: "steel",
    categoryLabel: "철골 · 판넬",
    title: "수원 물류창고",
    coverUrl: "/p1.jpg",
    images: [img(1)],
    region: { code: "41110", sido: "경기도", name: "수원시", lat: 0, lng: 0 },
    status: "completed",
    startedOn: "2023-03-01",
    completedOn: "2023-08-30",
    scale: "연면적 약 330㎡",
    clientType: "company",
    summary: "소개 문장",
    isFeatured: false,
    ...over,
  };
}

afterEach(cleanup);

describe("WorkDetail", () => {
  it("renders the title, badges and every filled info row", () => {
    render(<WorkDetail work={work()} prev={null} next={null} />);
    expect(screen.getByRole("heading", { level: 1, name: "수원 물류창고" })).toBeTruthy();
    const dl = screen.getByRole("heading", { name: "공사 정보" }).parentElement!;
    expect(within(dl).getByText("경기도 수원시")).toBeTruthy();
    expect(within(dl).getByText("2023.03 ~ 2023.08")).toBeTruthy();
    expect(within(dl).getByText("연면적 약 330㎡")).toBeTruthy();
    expect(within(dl).getByText("법인")).toBeTruthy();
  });

  it("hides info rows without a value", () => {
    const { container } = render(
      <WorkDetail work={work({ region: null, startedOn: null, completedOn: null, scale: null, clientType: null, summary: null })} prev={null} next={null} />,
    );
    const terms = [...container.querySelectorAll("dt")].map((d) => d.textContent);
    expect(terms).toEqual(["분야"]);
  });

  it("shows an in-progress period", () => {
    render(<WorkDetail work={work({ status: "in_progress", startedOn: "2026-04-10", completedOn: null })} prev={null} next={null} />);
    expect(screen.getByText("2026.04 ~ 진행중")).toBeTruthy();
  });

  it("has no gallery grid for a single photo, and the cover opens the viewer", () => {
    const { container } = render(<WorkDetail work={work()} prev={null} next={null} />);
    expect(container.querySelector(".work-detail__gallery")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "시공 사진 크게 보기" }));
    expect(screen.getByRole("dialog").getAttribute("data-count")).toBe("1");
  });

  it("shows a grid for 2+ photos and opens the viewer at the clicked photo", () => {
    const { container } = render(<WorkDetail work={work({ images: [img(1), img(2), img(3)] })} prev={null} next={null} />);
    expect(container.querySelectorAll(".work-detail__gallery button")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "사진 2 크게 보기" }));
    expect(screen.getByRole("dialog").getAttribute("data-index")).toBe("1");
  });

  it("links to neighbours, the list and the inquiry page", () => {
    render(<WorkDetail work={work()} prev={work({ id: 6, title: "이전 현장" })} next={work({ id: 8, title: "다음 현장" })} />);
    expect(screen.getByRole("link", { name: /이전 실적/ }).getAttribute("href")).toBe("/portfolio/6");
    expect(screen.getByRole("link", { name: /다음 실적/ }).getAttribute("href")).toBe("/portfolio/8");
    expect(screen.getByRole("link", { name: "목록으로" }).getAttribute("href")).toBe("/portfolio");
    expect(screen.getByRole("link", { name: /견적문의/ }).getAttribute("href")).toBe("/contact");
  });
});

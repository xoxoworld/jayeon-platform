import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Work } from "@/lib/data/types";
import { PortfolioMapView } from "@/components/portfolio/PortfolioMapView";

const suwon = { code: "41110", sido: "경기", name: "수원시", lat: 37.26, lng: 127.03 };
const hwaseong = { code: "41590", sido: "경기", name: "화성시", lat: 37.2, lng: 126.83 };
const work = (id: number, title: string, region: Work["region"]) =>
  ({
    id, category: "steel", categoryLabel: "철골 · 판넬", title, coverUrl: "/c.jpg", images: [], region,
    status: "completed", completedOn: "2024-05-01",
  }) as unknown as Work;

afterEach(cleanup);

describe("PortfolioMapView (no map keys)", () => {
  const works = [work(1, "수원 공장", suwon), work(2, "화성 물류", hwaseong), work(3, "지역 없음", null)];

  it("shows the fallback notice and a working region list", async () => {
    render(<PortfolioMapView works={works} />);
    expect(await screen.findByText("지도를 불러오지 못했습니다. 아래 지역 목록을 이용해 주세요.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /수원시 1/ })).toBeTruthy();
    expect(screen.queryByText(/수원 공장/)).toBeNull();
  });

  it("shows only the selected region's cards", async () => {
    render(<PortfolioMapView works={works} />);
    fireEvent.click(screen.getByRole("button", { name: /화성시/ }));
    expect(screen.getByText(/화성 물류/)).toBeTruthy();
    expect(screen.queryByText(/수원 공장/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /화성시/ }));
    expect(screen.queryByText(/화성 물류/)).toBeNull();
  });

  it("says so when no work has a region", () => {
    render(<PortfolioMapView works={[work(3, "지역 없음", null)]} />);
    expect(screen.getByText("지도에 표시할 실적이 없습니다")).toBeTruthy();
  });
});

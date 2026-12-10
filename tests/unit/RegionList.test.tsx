import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Work } from "@/lib/data/types";
import { groupByRegion } from "@/lib/portfolio/regions";
import { RegionList } from "@/components/portfolio/RegionList";

const suwon = { code: "41110", sido: "경기", name: "수원시", lat: 37.26, lng: 127.03 };
const hwaseong = { code: "41590", sido: "경기", name: "화성시", lat: 37.2, lng: 126.83 };
const w = (id: number, region: Work["region"], status: Work["status"] = "completed") => ({ id, region, status }) as Work;

const groups = groupByRegion([w(1, suwon), w(2, suwon, "in_progress"), w(3, suwon), w(4, hwaseong)]);

afterEach(cleanup);

describe("RegionList", () => {
  it("shows name and count, plus an in-progress badge only where there is one", () => {
    render(<RegionList groups={groups} selected={null} onSelect={() => {}} />);
    expect(screen.getByRole("button", { name: /수원시 3/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /화성시 1/ })).toBeTruthy();
    expect(screen.getAllByText("진행중 1")).toHaveLength(1);
  });

  it("reports the code on click and marks the selected region with aria-pressed", () => {
    const onSelect = vi.fn();
    render(<RegionList groups={groups} selected="41590" onSelect={onSelect} />);
    expect(screen.getByRole("button", { name: /화성시/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: /수원시/ }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: /수원시/ }));
    expect(onSelect).toHaveBeenCalledWith("41110");
  });
});

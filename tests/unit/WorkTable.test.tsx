// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { WorkTable } from "@/components/admin/WorkTable";
import type { AdminWork } from "@/lib/admin/works";

afterEach(cleanup);

const work = { id: 5, title: null, categoryLabel: "철골", isDemo: false, isPublished: true, sortOrder: 1, thumbUrl: null, status: "completed", regionName: null, isFeatured: false } as unknown as AdminWork;

describe("WorkTable", () => {
  it("links a work without a title using a placeholder", () => {
    render(<WorkTable works={[work]} />);
    expect(screen.getByRole("link", { name: "(제목 없음)" }).getAttribute("href")).toBe("/admin/works/5");
  });

  it("shows status, region and featured star", () => {
    const w = { ...work, status: "in_progress", regionName: "경기 화성시", isFeatured: true } as unknown as AdminWork;
    render(<WorkTable works={[w]} />);
    expect(screen.getByText("진행중")).toBeTruthy();
    expect(screen.getByText("경기 화성시")).toBeTruthy();
    expect(screen.getByLabelText("대표 실적")).toBeTruthy();
  });
});

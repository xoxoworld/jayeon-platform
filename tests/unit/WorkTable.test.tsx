// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WorkTable } from "@/components/admin/WorkTable";
import type { AdminWork } from "@/lib/admin/works";

const work = { id: 5, title: null, categoryLabel: "철골", isDemo: false, isPublished: true, sortOrder: 1, thumbUrl: null } as unknown as AdminWork;

describe("WorkTable", () => {
  it("links a work without a title using a placeholder", () => {
    render(<WorkTable works={[work]} />);
    expect(screen.getByRole("link", { name: "(제목 없음)" }).getAttribute("href")).toBe("/admin/works/5");
  });
});

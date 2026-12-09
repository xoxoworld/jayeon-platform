// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdminStat } from "@/lib/admin/content";

const saveSiteStats = vi.fn();
vi.mock("@/app/admin/(panel)/settings/actions", () => ({
  saveSiteStats: (...a: unknown[]) => saveSiteStats(...a),
}));
const { SiteStatsForm } = await import("@/components/admin/SiteStatsForm");

const stats: AdminStat[] = [
  { key: "career", label: "현장\n시공 경력", value: 15, suffix: "년+", is_demo: false },
  { key: "projects", label: "누적\n시공 현장", value: 500, suffix: "곳+", is_demo: false },
  { key: "fields", label: "시공\n분야", value: 4, suffix: "개", is_demo: false },
  { key: "rehire", label: "재시공\n의뢰", value: 80, suffix: "%", is_demo: false },
];

afterEach(cleanup);

describe("SiteStatsForm", () => {
  it("shows labels with line breaks in a textarea", () => {
    render(<SiteStatsForm stats={stats} />);
    const ta = screen.getAllByRole("textbox").find((e) => e.tagName === "TEXTAREA") as HTMLTextAreaElement;
    expect(ta.name).toBe("career.label");
    expect(ta.value).toBe("현장\n시공 경력");
  });

  it("shows the success message", async () => {
    saveSiteStats.mockResolvedValue({ ok: true, message: "저장했습니다." });
    const { container } = render(<SiteStatsForm stats={stats} />);
    fireEvent.submit(container.querySelector("form")!);
    expect(await screen.findByText("저장했습니다.")).toBeTruthy();
  });

  it("hides the success message once a field changes again", async () => {
    saveSiteStats.mockResolvedValue({ ok: true, message: "저장했습니다." });
    const { container } = render(<SiteStatsForm stats={stats} />);
    fireEvent.submit(container.querySelector("form")!);
    expect(await screen.findByText("저장했습니다.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("projects 값"), { target: { value: "501" } });
    expect(screen.queryByText("저장했습니다.")).toBeNull();
  });
});

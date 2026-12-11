import { describe, expect, it } from "vitest";
import { CLIENT_LABEL, STATUS_LABEL, formatPeriod, neighbors, regionLabel, workTitle } from "@/lib/portfolio/format";
import type { Work } from "@/lib/data/types";

describe("format", () => {
  it("workTitle falls back", () => {
    expect(workTitle({ id: 7, title: null, categoryLabel: "방수 · 바닥" })).toBe("방수 · 바닥 시공 사례 #7");
    expect(workTitle({ id: 7, title: "가", categoryLabel: "x" })).toBe("가");
  });
  it("formatPeriod", () => {
    expect(formatPeriod({ status: "completed", startedOn: "2023-03-02", completedOn: "2023-08-20" })).toBe("2023.03 ~ 2023.08");
    expect(formatPeriod({ status: "in_progress", startedOn: "2026-04-01", completedOn: null })).toBe("2026.04 ~ 진행중");
    expect(formatPeriod({ status: "completed", startedOn: null, completedOn: "2023-08-20" })).toBe("2023.08");
    expect(formatPeriod({ status: "in_progress", startedOn: null, completedOn: null })).toBe("진행중");
    expect(formatPeriod({ status: "completed", startedOn: "2023-03-02", completedOn: null })).toBe("2023.03 ~");
    expect(formatPeriod({ status: "completed", startedOn: null, completedOn: null })).toBeNull();
  });
  it("labels", () => {
    expect(CLIENT_LABEL).toEqual({ individual: "개인", company: "법인", public: "공공" });
    expect(STATUS_LABEL).toEqual({ in_progress: "진행중", completed: "준공" });
    expect(regionLabel({ code: "a", sido: "경기", name: "수원시", lat: 0, lng: 0 })).toBe("경기 수원시");
  });
  it("neighbors stay within the category", () => {
    const mk = (id: number, category: string) => ({ id, category }) as Work;
    const list = [mk(1, "a"), mk(2, "b"), mk(3, "a"), mk(4, "a")];
    expect(neighbors(list, 3)).toEqual({ prev: list[0], next: list[3] });
    expect(neighbors(list, 1).prev).toBeNull();
    expect(neighbors(list, 4).next).toBeNull();
    expect(neighbors(list, 99)).toEqual({ prev: null, next: null });
  });
});

import { describe, expect, it } from "vitest";
import { formatKstShort, formatKstVisit } from "@/lib/admin/format";

describe("formatKstVisit", () => {
  it("shows month/day, weekday and 24-hour time in KST", () => {
    expect(formatKstVisit("2026-12-10T01:00:00Z")).toBe("12/10(목) 10:00");
  });
  it("moves to the next KST day after 15:00 UTC", () => {
    expect(formatKstVisit("2026-12-09T15:00:00Z")).toBe("12/10(목) 00:00");
  });
});

describe("formatKstShort", () => {
  it("shows month/day and time in KST", () => {
    expect(formatKstShort("2026-12-08T05:02:00Z")).toBe("12/08 14:02");
  });
});

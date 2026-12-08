import { describe, expect, it } from "vitest";
import { slotDateWindow, toSlotInput } from "@/lib/admin/slotInput";

describe("toSlotInput", () => {
  it("builds +09:00 ISO strings", () => {
    expect(toSlotInput("2026-12-10", "10:00", 60)).toEqual({
      startsAt: "2026-12-10T10:00:00+09:00",
      endsAt: "2026-12-10T11:00:00+09:00",
    });
  });
  it("rolls over midnight into the next day", () => {
    expect(toSlotInput("2026-12-10", "23:30", 60).endsAt).toBe("2026-12-11T00:30:00+09:00");
  });
  it("rolls over month and year ends", () => {
    expect(toSlotInput("2026-12-31", "23:30", 90).endsAt).toBe("2027-01-01T01:00:00+09:00");
  });
  it.each([30, 60, 90, 120])("accepts %i minutes", (m) => {
    expect(() => toSlotInput("2026-12-10", "10:00", m)).not.toThrow();
  });
  it.each([0, 45, 150, -60, 60.5, Number.NaN])("rejects %s minutes", (m) => {
    expect(() => toSlotInput("2026-12-10", "10:00", m)).toThrow();
  });
});

describe("slotDateWindow", () => {
  it("spans today to today + 13 days in KST", () => {
    expect(slotDateWindow(new Date("2026-12-10T03:00:00Z"))).toEqual({ min: "2026-12-10", max: "2026-12-23" });
  });
  it("is already the next day in KST when UTC is still the previous evening", () => {
    // 2026-12-10 15:30Z = 2026-12-11 00:30 KST
    expect(slotDateWindow(new Date("2026-12-10T15:30:00Z"))).toEqual({ min: "2026-12-11", max: "2026-12-24" });
    // 2026-12-10 14:59Z = 2026-12-10 23:59 KST
    expect(slotDateWindow(new Date("2026-12-10T14:59:00Z")).min).toBe("2026-12-10");
  });
  it("rolls over month and year ends", () => {
    expect(slotDateWindow(new Date("2026-12-25T00:00:00Z"))).toEqual({ min: "2026-12-25", max: "2027-01-07" });
  });
});

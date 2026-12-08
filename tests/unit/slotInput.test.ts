import { describe, expect, it } from "vitest";
import { toSlotInput } from "@/lib/admin/slotInput";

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

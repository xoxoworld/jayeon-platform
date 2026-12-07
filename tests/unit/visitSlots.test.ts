import { describe, expect, it } from "vitest";
import { formatConfirmedAt, groupSlotsByKstDate } from "@/lib/visit/slots";
import type { Slot } from "@/lib/visit/types";

const slot = (id: number, startsAt: string, available = true): Slot => ({
  id,
  startsAt,
  endsAt: new Date(new Date(startsAt).getTime() + 3_600_000).toISOString(),
  available,
});

describe("groupSlotsByKstDate", () => {
  it("groups by the KST date, not UTC (midnight boundary)", () => {
    const [day] = groupSlotsByKstDate([slot(1, "2026-12-09T15:30:00Z")]);
    expect(day).toMatchObject({ date: "2026-12-10", label: "12/10 (목)" });
    expect(day!.slots[0]!.time).toBe("00:30");
  });

  it("puts same-day slots together and sorts days", () => {
    const days = groupSlotsByKstDate([
      slot(3, "2026-12-11T01:00:00Z"),
      slot(1, "2026-12-10T01:00:00Z"),
      slot(2, "2026-12-10T04:00:00Z"),
    ]);
    expect(days.map((d) => d.date)).toEqual(["2026-12-10", "2026-12-11"]);
    expect(days[0]!.slots.map((s) => s.time)).toEqual(["10:00", "13:00"]);
  });

  it("marks a day with no open time", () => {
    const [day] = groupSlotsByKstDate([slot(1, "2026-12-10T01:00:00Z", false), slot(2, "2026-12-10T04:00:00Z", false)]);
    expect(day!.hasAvailable).toBe(false);
  });
});

describe("formatConfirmedAt", () => {
  it("reads like the confirmation sentence", () => {
    expect(formatConfirmedAt("2026-12-10T04:00:00.000Z")).toBe("12월 10일(목) 13:00");
  });
});

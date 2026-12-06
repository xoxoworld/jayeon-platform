import { describe, expect, it } from "vitest";
import { formatPhone } from "@/lib/contact/formatPhone";

describe("formatPhone", () => {
  it.each([
    ["01012345678", "010-1234-5678"],
    ["0212345678", "021-234-5678"], // original rule kept as-is
    ["010-12a3", "010-123"],
    ["010123456789999", "010-1234-5678"], // over 11 digits is cut
    ["01", "01"],
    ["", ""],
  ])("%s → %s", (raw, expected) => {
    expect(formatPhone(raw)).toBe(expected);
  });
});

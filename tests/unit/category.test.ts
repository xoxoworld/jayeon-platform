import { describe, expect, it } from "vitest";
import { parseCategory } from "@/lib/portfolio/category";

const known = ["steel", "residence", "commercial", "civil", "floor"];

describe("parseCategory", () => {
  it("accepts a known slug", () => expect(parseCategory("steel", known)).toBe("steel"));
  it("falls back to all for an unknown slug", () => expect(parseCategory("xyz", known)).toBe("all"));
  it("falls back to all for an empty value", () => expect(parseCategory("", known)).toBe("all"));
  it("falls back to all when missing", () => expect(parseCategory(undefined, known)).toBe("all"));
  it("uses the first value of a repeated param", () =>
    expect(parseCategory(["civil", "steel"], known)).toBe("civil"));
});

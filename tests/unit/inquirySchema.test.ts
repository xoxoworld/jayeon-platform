import { describe, expect, it } from "vitest";
import { fieldErrors, inquiryInputSchema } from "@/lib/inquiries/schema";
import { categoryLabel, statusLabel } from "@/lib/inquiries/constants";

const valid = {
  name: "홍길동",
  phone: "010-1234-5678",
  category: "steel",
  area: "데모시",
  detail: "창고 신축 견적 부탁드립니다.",
  agree: true,
};
const parse = (patch: Record<string, unknown>) => inquiryInputSchema.safeParse({ ...valid, ...patch });

describe("inquiryInputSchema", () => {
  it("accepts a valid input and normalizes phone", () => {
    const r = parse({ phone: "010 1234 5678" });
    expect(r.success).toBe(true);
    expect(r.data?.phone).toBe("010-1234-5678");
  });

  it("rejects 8 and 12 digit phones", () => {
    expect(parse({ phone: "0101234" + "5" }).success).toBe(false);
    expect(parse({ phone: "010123456789" }).success).toBe(false);
  });

  it("rejects a phone that does not start with 0, as sitequote does", () => {
    expect(parse({ phone: "1012345678" }).success).toBe(false);
  });

  it("accepts a 9 digit phone", () => {
    expect(parse({ phone: "021234567" }).success).toBe(true);
  });

  it("limits name to 30 chars", () => {
    expect(parse({ name: "가".repeat(31) }).success).toBe(false);
    expect(parse({ name: "가".repeat(30) }).success).toBe(true);
    expect(parse({ name: "   " }).success).toBe(false);
  });

  it("requires detail of 10–2000 chars", () => {
    expect(parse({ detail: "가".repeat(9) }).success).toBe(false);
    expect(parse({ detail: "가".repeat(2000) }).success).toBe(true);
    expect(parse({ detail: "가".repeat(2001) }).success).toBe(false);
    // Counted in characters (code points) like the DB and sitequote, not UTF-16 units.
    expect(parse({ detail: "🏠".repeat(9) }).success).toBe(false);
    expect(parse({ detail: "🏠".repeat(10) }).success).toBe(true);
    expect(parse({ detail: "🏠".repeat(2000) }).success).toBe(true);
  });

  it("limits area to 50 chars and turns empty into null", () => {
    expect(parse({ area: "가".repeat(51) }).success).toBe(false);
    expect(parse({ area: "  " }).data?.area).toBeNull();
  });

  it("rejects an unknown category and turns empty into null", () => {
    expect(parse({ category: "space" }).success).toBe(false);
    expect(parse({ category: "" }).data?.category).toBeNull();
    expect(parse({ category: undefined }).data?.category).toBeNull();
  });

  it("requires consent", () => {
    expect(parse({ agree: false }).success).toBe(false);
  });

  it("fieldErrors returns the first message per field", () => {
    const r = parse({ phone: "12", detail: "짧음" });
    const errors = fieldErrors(r.error!);
    expect(Object.keys(errors).sort()).toEqual(["detail", "phone"]);
    expect(typeof errors.phone).toBe("string");
  });
});

describe("labels", () => {
  it("maps codes to Korean labels", () => {
    expect(categoryLabel("steel")).toBe("철골 · 판넬 공사");
    expect(categoryLabel(null)).toBe("-");
    expect(statusLabel("consulting")).toBe("상담 중");
  });
});

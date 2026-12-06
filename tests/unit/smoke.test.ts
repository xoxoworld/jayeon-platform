import { describe, expect, it } from "vitest";
import { SITE } from "@/lib/site";

describe("SITE demo contact", () => {
  it("uses demo phone and email, never the real company's", () => {
    expect(SITE.phone).toBe("000-0000-0000");
    expect(SITE.email).toBe("demo@jayeon-platform.example");
  });
});

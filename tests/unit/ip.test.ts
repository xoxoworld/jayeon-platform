import { describe, expect, it } from "vitest";
import { clientIp, hashIp } from "@/lib/inquiries/ip";

describe("clientIp", () => {
  it("takes the first x-forwarded-for value", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": " 203.0.113.7 , 10.0.0.1" }))).toBe("203.0.113.7");
  });

  it("falls back to x-real-ip, then unknown", () => {
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});

describe("hashIp", () => {
  it("is stable, salt-dependent and never contains the ip", () => {
    const a = hashIp("203.0.113.7", "s1");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(hashIp("203.0.113.7", "s1")).toBe(a);
    expect(hashIp("203.0.113.7", "s2")).not.toBe(a);
    expect(a).not.toContain("203");
  });
});

import { describe, expect, it } from "vitest";
import { VisitApiError } from "@/lib/visit/api";
import { describeError } from "@/lib/visit/errors";
import { nextIdempotencyKey } from "@/lib/visit/idempotency";

const err = (status: number, code: string, extra: Partial<VisitApiError> = {}) =>
  Object.assign(new VisitApiError(status, code, "server message"), extra);

describe("describeError", () => {
  it.each([
    [409, "SLOT_TAKEN"],
    [404, "SLOT_NOT_FOUND"], // the 04:00 reset removed the slot
    [422, "SLOT_IN_PAST"],
  ])("%s %s asks for another time and a fresh list", (status, code) => {
    const d = describeError(err(status, code));
    expect(d.refreshSlots).toBe(true);
    expect(d.message).toContain("다른 시간을 선택");
  });

  it("puts validation details on the fields", () => {
    const d = describeError(err(400, "VALIDATION_FAILED", { details: [{ path: "phone", message: "전화번호 형식이 올바르지 않습니다." }] }));
    expect(d.fieldErrors.phone).toBe("전화번호 형식이 올바르지 않습니다.");
    expect(d.refreshSlots).toBe(false);
  });

  it("tells how long to wait on 429", () => {
    expect(describeError(err(429, "TOO_MANY_REQUESTS", { retryAfter: 42 })).message).toContain("42초");
  });

  it("explains a network failure without refreshing", () => {
    const d = describeError(err(0, "NETWORK"));
    expect(d.message).toContain("네트워크");
    expect(d.refreshSlots).toBe(false);
  });

  it("falls back for anything else", () => {
    expect(describeError(new Error("boom")).message).toContain("잠시 후 다시 시도");
  });
});

describe("nextIdempotencyKey", () => {
  const uuid = (() => {
    let n = 0;
    return () => `uuid-${++n}`;
  })();

  it("keeps the key for an unchanged retry and renews it when the content changes", () => {
    const first = nextIdempotencyKey(null, "A", uuid);
    expect(first).toEqual({ payload: "A", key: "uuid-1" });
    expect(nextIdempotencyKey(first, "A", uuid)).toEqual(first);
    expect(nextIdempotencyKey(first, "B", uuid)).toEqual({ payload: "B", key: "uuid-2" });
  });
});

import { describe, expect, it } from "vitest";
import { forwardLabel } from "@/lib/admin/forward";

const row = (forward_status: string | null, forward_attempts = 0, forward_error: string | null = null) => ({
  forward_status,
  forward_attempts,
  forward_error,
});

describe("forwardLabel", () => {
  it.each([
    [row("sent", 1), "전달됨"],
    [row("pending", 0), "대기"],
    [row("pending", 2, "http_503"), "대기 (2회 시도)"],
    [row("failed", 1, "http_422"), "실패 (http_422)"],
    [row("failed", 7, null), "실패"],
    [row(null), null],
  ])("%o → %s", (r, label) => {
    expect(forwardLabel(r)).toBe(label);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { log } from "@/lib/log";

afterEach(() => vi.restoreAllMocks());

describe("log", () => {
  it("writes one JSON line with time, level, message and fields", () => {
    const out = vi.spyOn(console, "log").mockImplementation(() => {});
    log.info("hello", { n: 1 });
    expect(out).toHaveBeenCalledTimes(1);
    const entry = JSON.parse(out.mock.calls[0]![0] as string);
    expect(entry).toMatchObject({ level: "info", msg: "hello", n: 1 });
    expect(Date.parse(entry.time)).not.toBeNaN();
  });

  it("sends warnings and errors to stderr", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    log.warn("w");
    log.error("e");
    expect(JSON.parse(warn.mock.calls[0]![0] as string).level).toBe("warn");
    expect(JSON.parse(error.mock.calls[0]![0] as string).level).toBe("error");
  });

  it("turns errors into plain objects and never throws on odd values", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    log.error("failed", { err: Object.assign(new Error("boom"), { code: "42501" }), circular, big: BigInt(1) });
    const entry = JSON.parse(error.mock.calls[0]![0] as string);
    expect(entry.err).toMatchObject({ name: "Error", message: "boom", code: "42501" });
    expect(entry.circular).toEqual({ self: "[Circular]" });
    expect(entry.big).toBe("1");
  });
});

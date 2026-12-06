import { describe, expect, it } from "vitest";
import { findForbidden, parseForbidden } from "../e2e/forbidden";

describe("forbidden-string check", () => {
  it("parses a |-separated env value, ignoring blanks", () => {
    expect(parseForbidden(" aa | bb ||")).toEqual(["aa", "bb"]);
    expect(parseForbidden(undefined)).toEqual([]);
  });

  it("reports which forbidden strings appear in the text", () => {
    expect(findForbidden("call 012-345 now", ["012-345", "nope"])).toEqual(["012-345"]);
    expect(findForbidden("clean page", ["012-345"])).toEqual([]);
  });
});

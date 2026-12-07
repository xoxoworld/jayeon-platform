import { describe, expect, it } from "vitest";
import { assertLocalDb } from "../integration/test-db";

describe("assertLocalDb", () => {
  it.each(["http://127.0.0.1:54321", "http://localhost:54321", "http://[::1]:54321"])("accepts %s", (url) => {
    expect(() => assertLocalDb(url, {})).not.toThrow();
  });

  it("rejects a hosted project", () => {
    expect(() => assertLocalDb("https://abc.supabase.co", {})).toThrow(/not a local Supabase/);
  });

  it("rejects a missing url", () => {
    expect(() => assertLocalDb(undefined, {})).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("allows a hosted project only with ALLOW_REMOTE_TEST_DB=1", () => {
    expect(() => assertLocalDb("https://abc.supabase.co", { ALLOW_REMOTE_TEST_DB: "1" })).not.toThrow();
    expect(() => assertLocalDb("https://abc.supabase.co", { ALLOW_REMOTE_TEST_DB: "true" })).toThrow();
  });
});

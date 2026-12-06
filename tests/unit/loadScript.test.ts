import { describe, expect, it } from "vitest";
import { loadScript } from "@/lib/loadScript";

describe("loadScript", () => {
  it("appends a given SDK script only once and shares the pending promise", async () => {
    const src = "https://example.test/sdk.js?key=1";
    const a = loadScript(src);
    const b = loadScript(src);
    expect(b).toBe(a);
    const tags = document.head.querySelectorAll(`script[src="${src}"]`);
    expect(tags).toHaveLength(1);
    (tags[0] as HTMLScriptElement).onload?.(new Event("load"));
    await a;
    expect(loadScript(src)).toBe(a); // later mounts reuse the loaded script
  });

  it("lets a failed load be retried", async () => {
    const src = "https://example.test/broken.js";
    const first = loadScript(src);
    (document.head.querySelector(`script[src="${src}"]`) as HTMLScriptElement).onerror?.(new Event("error"));
    await expect(first).rejects.toThrow();
    expect(loadScript(src)).not.toBe(first);
  });
});

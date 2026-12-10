import { describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";

describe("AfterLoad", () => {
  it("renders nothing until the page has loaded and a frame has painted", async () => {
    vi.resetModules();
    const state = vi.spyOn(document, "readyState", "get").mockReturnValue("loading");
    const { AfterLoad } = await import("@/components/common/AfterLoad");
    const { container } = render(<AfterLoad><img alt="" src="/a.webp" /></AfterLoad>);
    expect(container.querySelector("img")).toBeNull();

    state.mockReturnValue("complete");
    await act(async () => {
      window.dispatchEvent(new Event("load"));
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(container.querySelector("img")).not.toBeNull();
    state.mockRestore();
  });

  it("renders soon after mount when the page is already loaded (client navigation)", async () => {
    vi.resetModules();
    const { AfterLoad } = await import("@/components/common/AfterLoad");
    const { container } = render(<AfterLoad><img alt="" src="/b.webp" /></AfterLoad>);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(container.querySelector("img")).not.toBeNull();
  });
});

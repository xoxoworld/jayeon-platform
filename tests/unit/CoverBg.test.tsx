import { describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import { CoverBg } from "@/components/common/CoverBg";

describe("CoverBg", () => {
  it("renders a decorative, lazily loaded image inside the given wrapper class", () => {
    const { container } = render(<CoverBg className="main-biz__bg" src="/images/portfolio/5812.webp" sizes="50vw" />);
    const wrap = container.querySelector(".main-biz__bg");
    const img = wrap?.querySelector("img");
    expect(img).not.toBeNull();
    expect(img?.getAttribute("alt")).toBe("");
    expect(img?.getAttribute("loading")).toBe("lazy");
    expect(img?.getAttribute("sizes")).toBe("50vw");
    expect(img?.getAttribute("src")).toContain("5812.webp");
    expect(wrap?.getAttribute("style")).toBeNull();
  });

  it("loads eagerly with priority", () => {
    const { container } = render(<CoverBg className="main-visual__bg" src="/images/portfolio/5842.webp" priority />);
    const img = container.querySelector(".main-visual__bg img");
    expect(img?.getAttribute("loading")).not.toBe("lazy");
    expect(img?.getAttribute("sizes")).toBe("100vw");
  });

  it("with defer, keeps the wrapper but adds the image only after load", async () => {
    const state = vi.spyOn(document, "readyState", "get").mockReturnValue("loading");
    const { container } = render(<CoverBg className="main-contact__bg" src="/images/portfolio/5795.webp" defer />);
    expect(container.querySelector(".main-contact__bg")).not.toBeNull();
    expect(container.querySelector(".main-contact__bg img")).toBeNull();
    state.mockReturnValue("complete");
    await act(async () => {
      window.dispatchEvent(new Event("load"));
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(container.querySelector(".main-contact__bg img")?.getAttribute("src")).toContain("5795.webp");
    state.mockRestore();
  });
});

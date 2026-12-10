import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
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
});

import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { SubVisualBg } from "@/components/common/SubVisualBg";

describe("SubVisualBg", () => {
  it("renders a decorative, eagerly loaded image inside .sub-visual__bg", () => {
    const { container } = render(<SubVisualBg src="/images/portfolio/5842.webp" />);
    const wrap = container.querySelector(".sub-visual__bg");
    const img = wrap?.querySelector("img");
    expect(img).not.toBeNull();
    expect(img?.getAttribute("alt")).toBe("");
    expect(img?.getAttribute("loading")).not.toBe("lazy");
    expect(img?.getAttribute("src")).toContain("5842.webp");
    expect(wrap?.getAttribute("style")).toBeNull();
  });
});

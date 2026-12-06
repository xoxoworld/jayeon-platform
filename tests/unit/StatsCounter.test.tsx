import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { StatsCounter } from "@/components/main/StatsCounter";

describe("StatsCounter", () => {
  it("renders nothing when there are no stats", () => {
    const { container } = render(<StatsCounter stats={[]} />);
    expect(container.innerHTML).toBe("");
  });

  it("renders one item per stat with label lines and suffix", () => {
    const { container } = render(
      <StatsCounter stats={[{ key: "career", label: "현장\n시공 경력", value: 15, suffix: "년+" }]} />,
    );
    expect(container.querySelectorAll(".main-stats__item")).toHaveLength(1);
    expect(container.querySelector(".main-stats__label")?.innerHTML).toBe("현장<br>시공 경력");
    expect(container.querySelector(".main-stats__num small")?.textContent).toBe("년+");
  });
});

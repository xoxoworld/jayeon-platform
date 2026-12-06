import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { FaqList } from "@/components/contact/FaqList";

describe("FaqList", () => {
  it("shows an empty message when there are no FAQs", () => {
    render(<FaqList faqs={[]} />);
    expect(screen.getByText("등록된 질문이 없습니다.")).toBeTruthy();
  });

  it("toggles answers one at a time with aria-expanded", () => {
    render(
      <FaqList
        faqs={[
          { id: 1, question: "Q1", answer: "A1" },
          { id: 2, question: "Q2", answer: "A2" },
        ]}
      />,
    );
    const [q1, q2] = screen.getAllByRole("button");
    expect(q1.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(q2);
    expect(q2.getAttribute("aria-expanded")).toBe("true");
    expect(q1.getAttribute("aria-expanded")).toBe("false");
  });
});

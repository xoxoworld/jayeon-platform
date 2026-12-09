// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdminFaq } from "@/lib/admin/content";

vi.mock("@/app/admin/(panel)/faqs/actions", () => ({
  createFaq: vi.fn(),
  updateFaq: vi.fn(),
  deleteFaq: vi.fn(),
  moveFaq: vi.fn(),
}));
const { FaqTable } = await import("@/components/admin/FaqTable");

const faq = (id: number, published: boolean): AdminFaq => ({
  id,
  question: `질문 ${id}`,
  answer: "답변",
  sort_order: id,
  is_published: published,
  is_demo: false,
});

afterEach(cleanup);

describe("FaqTable", () => {
  it("renders unpublished rows with ○", () => {
    render(<FaqTable faqs={[faq(1, true), faq(2, false)]} />);
    const rows = screen.getAllByRole("row");
    expect(within(rows[1]).getByText("●")).toBeTruthy();
    expect(within(rows[2]).getByText("○")).toBeTruthy();
  });

  it("first row has no enabled ↑ and last row no enabled ↓", () => {
    render(<FaqTable faqs={[faq(1, true), faq(2, true), faq(3, true)]} />);
    const ups = screen.getAllByRole("button", { name: "위로" }) as HTMLButtonElement[];
    const downs = screen.getAllByRole("button", { name: "아래로" }) as HTMLButtonElement[];
    expect(ups[0].disabled).toBe(true);
    expect(ups[1].disabled).toBe(false);
    expect(downs[1].disabled).toBe(false);
    expect(downs[2].disabled).toBe(true);
  });
});

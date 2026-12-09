// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdminFaq } from "@/lib/admin/content";

const moveFaq = vi.fn();
const deleteFaq = vi.fn();
vi.mock("@/app/admin/(panel)/faqs/actions", () => ({
  createFaq: vi.fn(),
  updateFaq: vi.fn(),
  deleteFaq: (...a: unknown[]) => deleteFaq(...a),
  moveFaq: (...a: unknown[]) => moveFaq(...a),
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

  it("clears the error banner after a successful action", async () => {
    moveFaq.mockResolvedValueOnce({ ok: false, message: "순서를 바꿀 수 없습니다." }).mockResolvedValueOnce({ ok: true });
    render(<FaqTable faqs={[faq(1, true), faq(2, true)]} />);
    const down = () => screen.getAllByRole("button", { name: "아래로" })[0];
    fireEvent.click(down());
    expect(await screen.findByRole("alert")).toBeTruthy();
    await waitFor(() => expect((down() as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(down());
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("clears the error banner when opening the add form", async () => {
    moveFaq.mockResolvedValueOnce({ ok: false, message: "순서를 바꿀 수 없습니다." });
    render(<FaqTable faqs={[faq(1, true), faq(2, true)]} />);
    fireEvent.click(screen.getAllByRole("button", { name: "아래로" })[0]);
    expect(await screen.findByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "+ FAQ 추가" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("clears a stale error banner when a delete starts and succeeds", async () => {
    moveFaq.mockResolvedValueOnce({ ok: false, message: "순서를 바꿀 수 없습니다." });
    deleteFaq.mockResolvedValueOnce({ ok: true });
    render(<FaqTable faqs={[faq(1, true), faq(2, true)]} />);
    fireEvent.click(screen.getAllByRole("button", { name: "아래로" })[0]);
    expect(await screen.findByRole("alert")).toBeTruthy();
    const del = screen.getAllByRole("button", { name: "삭제" })[0];
    fireEvent.click(del);
    fireEvent.click(screen.getByRole("button", { name: "정말 삭제" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(deleteFaq).toHaveBeenCalled();
  });
});

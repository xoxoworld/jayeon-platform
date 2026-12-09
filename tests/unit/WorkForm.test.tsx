import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkForm } from "@/components/admin/WorkForm";

afterEach(cleanup);
const categories = [{ slug: "steel", label: "철골" }];

describe("WorkForm", () => {
  it("new work has 공개 unchecked", () => {
    render(<WorkForm categories={categories} action={vi.fn()} />);
    expect((screen.getByLabelText("공개") as HTMLInputElement).checked).toBe(false);
  });

  it("shows field errors from the action state", async () => {
    const action = vi.fn().mockResolvedValue({
      ok: false,
      message: "입력값을 확인해 주세요.",
      fields: { title: "제목을 입력해 주세요." },
    });
    render(<WorkForm categories={categories} action={action} />);
    fireEvent.change(screen.getByLabelText("제목"), { target: { value: "x" } });
    (screen.getByRole("button", { name: "저장" }) as HTMLButtonElement).form!.requestSubmit();
    expect(await screen.findByText("제목을 입력해 주세요.")).toBeTruthy();
    expect(screen.getByText("입력값을 확인해 주세요.")).toBeTruthy();
  });
});

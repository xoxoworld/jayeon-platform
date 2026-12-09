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

  it("does not require a title", () => {
    render(<WorkForm categories={categories} action={vi.fn()} />);
    expect((screen.getByLabelText("제목") as HTMLInputElement).required).toBe(false);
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

describe("WorkForm input retention", () => {
  it("keeps typed values after a validation error", async () => {
    const action = vi.fn().mockResolvedValue({
      ok: false,
      message: "입력값을 확인해 주세요.",
      fields: { completed_on: "완료일을 YYYY-MM-DD 형식으로 입력해 주세요." },
    });
    render(<WorkForm categories={categories} action={action} />);
    fireEvent.change(screen.getByLabelText("제목"), { target: { value: "창고 신축" } });
    fireEvent.change(screen.getByLabelText("위치"), { target: { value: "경기 화성" } });
    fireEvent.change(screen.getByLabelText("순서"), { target: { value: "7" } });
    fireEvent.click(screen.getByLabelText("공개"));
    (screen.getByRole("button", { name: "저장" }) as HTMLButtonElement).form!.requestSubmit();
    await screen.findByText("완료일을 YYYY-MM-DD 형식으로 입력해 주세요.");
    expect((screen.getByLabelText("제목") as HTMLInputElement).value).toBe("창고 신축");
    expect((screen.getByLabelText("위치") as HTMLInputElement).value).toBe("경기 화성");
    expect((screen.getByLabelText("순서") as HTMLInputElement).value).toBe("7");
    expect((screen.getByLabelText("공개") as HTMLInputElement).checked).toBe(true);
  });
});

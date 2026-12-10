import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkForm } from "@/components/admin/WorkForm";

afterEach(cleanup);
const categories = [{ slug: "steel", label: "철골" }];
const regions = [
  { code: "11110", sido: "서울", name: "종로구", lat: 37.5, lng: 127 },
  { code: "41590", sido: "경기", name: "화성시", lat: 37.2, lng: 127 },
  { code: "41220", sido: "경기", name: "평택시", lat: 37, lng: 127 },
  { code: "26110", sido: "부산", name: "중구", lat: 35, lng: 129 },
];

describe("WorkForm", () => {
  it("new work has 공개 unchecked", () => {
    render(<WorkForm categories={categories} regions={regions} action={vi.fn()} />);
    expect((screen.getByLabelText("공개") as HTMLInputElement).checked).toBe(false);
  });

  it("does not require a title", () => {
    render(<WorkForm categories={categories} regions={regions} action={vi.fn()} />);
    expect((screen.getByLabelText("제목") as HTMLInputElement).required).toBe(false);
  });

  it("shows field errors from the action state", async () => {
    const action = vi.fn().mockResolvedValue({
      ok: false,
      message: "입력값을 확인해 주세요.",
      fields: { title: "제목을 입력해 주세요." },
    });
    render(<WorkForm categories={categories} regions={regions} action={action} />);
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
      fields: { completed_on: "준공일을 YYYY-MM-DD 형식으로 입력해 주세요." },
    });
    render(<WorkForm categories={categories} regions={regions} action={action} />);
    fireEvent.change(screen.getByLabelText("제목"), { target: { value: "창고 신축" } });
    fireEvent.change(screen.getByLabelText("현장 규모"), { target: { value: "연면적 1,200㎡" } });
    fireEvent.change(screen.getByLabelText("순서"), { target: { value: "7" } });
    fireEvent.click(screen.getByLabelText("공개"));
    (screen.getByRole("button", { name: "저장" }) as HTMLButtonElement).form!.requestSubmit();
    await screen.findByText("준공일을 YYYY-MM-DD 형식으로 입력해 주세요.");
    expect((screen.getByLabelText("제목") as HTMLInputElement).value).toBe("창고 신축");
    expect((screen.getByLabelText("현장 규모") as HTMLInputElement).value).toBe("연면적 1,200㎡");
    expect((screen.getByLabelText("순서") as HTMLInputElement).value).toBe("7");
    expect((screen.getByLabelText("공개") as HTMLInputElement).checked).toBe(true);
  });
});

describe("WorkForm portfolio details", () => {
  it("groups regions by sido with a leading 선택 안 함", () => {
    const { container } = render(<WorkForm categories={categories} regions={regions} action={vi.fn()} />);
    expect(container.querySelectorAll("select[name=region_code] optgroup")).toHaveLength(3);
    const first = container.querySelector("select[name=region_code] option") as HTMLOptionElement;
    expect(first.textContent).toBe("선택 안 함");
    expect(first.value).toBe("");
  });

  it("disables and clears 준공일 when in progress", () => {
    render(<WorkForm categories={categories} regions={regions} action={vi.fn()} />);
    const done = screen.getByLabelText("준공일") as HTMLInputElement;
    fireEvent.change(done, { target: { value: "2026-05-01" } });
    expect(done.disabled).toBe(false);
    fireEvent.click(screen.getByLabelText("진행중"));
    expect(done.disabled).toBe(true);
    expect(done.value).toBe("");
    fireEvent.click(screen.getByLabelText("준공"));
    expect(done.disabled).toBe(false);
  });

  it("shows the summary character count", () => {
    render(<WorkForm categories={categories} regions={regions} action={vi.fn()} />);
    expect(screen.getByText("0/300")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("소개"), { target: { value: "안녕하세요" } });
    expect(screen.getByText("5/300")).toBeTruthy();
  });
});

describe("WorkForm values survive a form action", () => {
  const results = {
    error: { ok: false, message: "입력값을 확인해 주세요.", fields: { title: "x" } },
    ok: { ok: true },
  } as const;

  for (const [name, result] of Object.entries(results)) {
    it(`keeps every new control after an ${name} result`, async () => {
      const action = vi.fn().mockResolvedValue(result);
      const { container } = render(<WorkForm categories={categories} regions={regions} action={action} />);
      fireEvent.change(container.querySelector("select[name=region_code]")!, { target: { value: "41590" } });
      fireEvent.click(screen.getByLabelText("진행중"));
      fireEvent.change(screen.getByLabelText("착공일"), { target: { value: "2026-03-01" } });
      fireEvent.change(screen.getByLabelText("발주처"), { target: { value: "company" } });
      fireEvent.change(screen.getByLabelText("소개"), { target: { value: "소개글" } });
      fireEvent.click(screen.getByLabelText("대표 실적"));
      (screen.getByRole("button", { name: "저장" }) as HTMLButtonElement).form!.requestSubmit();
      await screen.findByText(name === "ok" ? "저장됨" : "x");
      expect((container.querySelector("select[name=region_code]") as HTMLSelectElement).value).toBe("41590");
      expect((screen.getByLabelText("진행중") as HTMLInputElement).checked).toBe(true);
      expect((screen.getByLabelText("준공") as HTMLInputElement).checked).toBe(false);
      expect((screen.getByLabelText("준공일") as HTMLInputElement).disabled).toBe(true);
      expect((screen.getByLabelText("착공일") as HTMLInputElement).value).toBe("2026-03-01");
      expect((screen.getByLabelText("발주처") as HTMLSelectElement).value).toBe("company");
      expect((screen.getByLabelText("소개") as HTMLTextAreaElement).value).toBe("소개글");
      expect((screen.getByLabelText("대표 실적") as HTMLInputElement).checked).toBe(true);
    });
  }
});

describe("WorkForm with no regions loaded", () => {
  it("disables the region select, explains, and keeps the current region_code on save", () => {
    const work = { id: 1, categorySlug: "steel", regionCode: "41590", status: "completed", sortOrder: 0 } as never;
    const { container } = render(<WorkForm categories={categories} regions={[]} work={work} action={vi.fn()} />);
    expect(screen.getByText("지역 목록을 불러오지 못했습니다")).toBeTruthy();
    expect((container.querySelector("select[name=region_code]") as HTMLSelectElement).disabled).toBe(true);
    const hidden = container.querySelector("input[type=hidden][name=region_code]") as HTMLInputElement;
    expect(hidden.value).toBe("41590");
  });
});

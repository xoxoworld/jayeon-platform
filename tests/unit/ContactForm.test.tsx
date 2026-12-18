import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContactForm } from "@/components/contact/ContactForm";

const fetchMock = vi.fn();

function fill() {
  fireEvent.change(screen.getByLabelText(/성함/), { target: { value: "홍길동" } });
  fireEvent.change(screen.getByLabelText(/연락처/), { target: { value: "010-1234-5678" } });
  fireEvent.change(screen.getByLabelText("공사 분야"), { target: { value: "steel" } });
  fireEvent.change(screen.getByLabelText(/공사 내용/), { target: { value: "창고 신축 견적 부탁드립니다." } });
  fireEvent.click(screen.getByLabelText(/개인정보 수집/));
}

const respond = (status: number, body: unknown) =>
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));

async function submit() {
  await act(async () => {
    fireEvent.submit(document.querySelector("form")!);
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  render(<ContactForm />);
  fill();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ContactForm", () => {
  it("posts JSON with the category code to /api/inquiries", async () => {
    respond(201, { ok: true });
    await submit();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/inquiries");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toMatchObject({
      name: "홍길동",
      phone: "010-1234-5678",
      category: "steel",
      agree: true,
      botcheck: false,
    });
  });

  it("sends one request when submitted twice quickly", async () => {
    let resolve!: (r: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise<Response>((r) => (resolve = r)));
    await act(async () => {
      fireEvent.submit(document.querySelector("form")!);
      fireEvent.submit(document.querySelector("form")!);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((screen.getByRole("button", { name: /문의하기/ }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => resolve(new Response(JSON.stringify({ ok: true }), { status: 201 })));
  });

  it("resets the form and shows a status message on success", async () => {
    respond(201, { ok: true });
    await submit();
    expect(screen.getByRole("status").textContent).toContain("문의가 접수되었습니다");
    expect((screen.getByLabelText(/성함/) as HTMLInputElement).value).toBe("");
  });

  it("shows a 422 field error under phone", async () => {
    respond(422, { error: { code: "validation_failed", message: "입력 내용을 확인해 주세요.", fields: { phone: "연락처를 정확히 입력해 주세요." } } });
    await submit();
    const phone = screen.getByLabelText(/연락처/);
    expect(phone.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(phone.getAttribute("aria-describedby")!)!.textContent).toBe("연락처를 정확히 입력해 주세요.");
  });

  it("shows the server message for 429", async () => {
    respond(429, { error: { code: "rate_limited", message: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." } });
    await submit();
    expect(screen.getByRole("alert").textContent).toBe("요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.");
  });

  it("shows a fallback alert on network failure", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await submit();
    expect(screen.getByRole("alert").textContent).toBe("네트워크 오류입니다. 잠시 후 다시 시도해 주세요.");
  });

  it("tells the visitor the inquiry goes to the sitequote demo, which stores name and phone partly masked", () => {
    const label = screen.getByText(/개인정보 수집/).textContent ?? "";
    expect(label).toContain("sitequote");
    // jayeon sends them as entered; sitequote masks them when it stores them.
    expect(label).toContain("가려 저장됩니다");
    expect(label).not.toContain("가린 상태로");
  });
});

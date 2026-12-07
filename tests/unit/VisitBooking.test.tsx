import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VisitBooking } from "@/components/contact/VisitBooking";

const API = "https://visit-api.test";
const fetchMock = vi.fn();

const SLOTS = [
  { id: 7, startsAt: "2026-12-10T04:00:00.000Z", endsAt: "2026-12-10T05:00:00.000Z", available: true }, // 12/10 (목) 13:00
  { id: 8, startsAt: "2026-12-10T06:00:00.000Z", endsAt: "2026-12-10T07:00:00.000Z", available: false },
  { id: 9, startsAt: "2026-12-11T01:00:00.000Z", endsAt: "2026-12-11T02:00:00.000Z", available: true },
];
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const slotsOk = (slots = SLOTS) => fetchMock.mockResolvedValueOnce(json(200, { slots }));
const hang = () =>
  fetchMock.mockImplementationOnce(
    (_u: string, init: RequestInit) =>
      new Promise((_r, reject) => init.signal?.addEventListener("abort", () => reject(init.signal!.reason))),
  );

const flush = () => act(async () => {});
const posts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "POST");
const slotGets = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/slots"));

async function pickAndFill() {
  fireEvent.click(await screen.findByRole("button", { name: /12\/10 \(목\)/ }));
  fireEvent.click(screen.getByRole("button", { name: "13:00" }));
  fireEvent.change(screen.getByLabelText(/성함/), { target: { value: "홍길동" } });
  fireEvent.change(screen.getByLabelText(/연락처/), { target: { value: "01012345678" } });
  fireEvent.change(screen.getByLabelText(/현장 주소/), { target: { value: "경기도 화성시 1" } });
  fireEvent.click(screen.getByLabelText(/개인정보 수집/));
}
const submit = () => act(async () => void fireEvent.submit(document.querySelector("form")!));

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("VisitBooking", () => {
  it("shows a phone fallback and calls nothing without an API URL", () => {
    render(<VisitBooking />);
    expect(screen.getByText(/온라인 방문 예약을 준비 중입니다/)).toBeTruthy();
    expect(document.querySelector('a[href^="tel:"]')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("always shows the demo notice", async () => {
    slotsOk();
    render(<VisitBooking apiUrl={API} />);
    expect(screen.getByText("포트폴리오 데모입니다. 입력하신 정보는 매일 새벽 4시에 삭제됩니다.")).toBeTruthy();
    await flush();
  });

  it("says the server is waking after 3 seconds, and offers a retry after 75", async () => {
    vi.useFakeTimers();
    hang();
    render(<VisitBooking apiUrl={API} />);
    expect(screen.queryByText(/예약 서버를 준비하고 있어요/)).toBeNull();
    await act(async () => void vi.advanceTimersByTime(3_000));
    expect(screen.getByText("예약 서버를 준비하고 있어요 (최대 1분)")).toBeTruthy();
    await act(async () => void vi.advanceTimersByTime(72_000));
    const retry = screen.getByRole("button", { name: "다시 시도" });
    vi.useRealTimers();
    slotsOk();
    await act(async () => void fireEvent.click(retry));
    expect(await screen.findByRole("button", { name: /12\/10 \(목\)/ })).toBeTruthy();
    expect(slotGets()).toHaveLength(2);
  });

  it("says so when nothing is open", async () => {
    slotsOk(SLOTS.map((s) => ({ ...s, available: false })));
    render(<VisitBooking apiUrl={API} />);
    expect(await screen.findByText(/현재 예약 가능한 시간이 없습니다/)).toBeTruthy();
    expect(document.querySelector('a[href^="tel:"]')).toBeTruthy();
  });

  it("books and confirms in Korean time", async () => {
    slotsOk();
    render(<VisitBooking apiUrl={API} />);
    await pickAndFill();
    expect((screen.getByRole("button", { name: /15:00/ }) as HTMLButtonElement).disabled).toBe(true); // taken
    fetchMock.mockResolvedValueOnce(json(201, { id: 12, slotId: 7, status: "confirmed" }));
    await submit();
    expect(await screen.findByText("12월 10일(목) 13:00 방문 예약이 확정되었습니다.")).toBeTruthy();
    expect(screen.getByText("예약번호 #12")).toBeTruthy();
    const body = JSON.parse(posts()[0]![1].body);
    expect(body).toEqual({ slotId: 7, customerName: "홍길동", phone: "010-1234-5678", address: "경기도 화성시 1" });
  });

  // MotionProvider only scans [data-reveal] on route change: a new one mounted later stays at opacity 0.
  it("keeps the confirmation inside the [data-reveal] element that was there from the start", async () => {
    slotsOk();
    render(<VisitBooking apiUrl={API} />);
    const reveal = document.querySelector("[data-reveal]");
    await pickAndFill();
    fetchMock.mockResolvedValueOnce(json(201, { id: 12, slotId: 7, status: "confirmed" }));
    await submit();
    const done = await screen.findByText(/방문 예약이 확정되었습니다/);
    expect(document.querySelectorAll("[data-reveal]")).toHaveLength(1);
    expect(document.querySelector("[data-reveal]")).toBe(reveal);
    expect(reveal!.contains(done)).toBe(true);
  });

  it("sends one request for a double click", async () => {
    slotsOk();
    render(<VisitBooking apiUrl={API} />);
    await pickAndFill();
    fetchMock.mockResolvedValueOnce(json(201, { id: 12, slotId: 7, status: "confirmed" }));
    await act(async () => {
      fireEvent.submit(document.querySelector("form")!);
      fireEvent.submit(document.querySelector("form")!);
    });
    expect(posts()).toHaveLength(1);
  });

  it("reuses the Idempotency-Key when the same booking is retried after a network error", async () => {
    slotsOk();
    render(<VisitBooking apiUrl={API} />);
    await pickAndFill();
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await submit();
    expect(await screen.findByText(/네트워크 오류/)).toBeTruthy();
    fetchMock.mockResolvedValueOnce(json(201, { id: 12, slotId: 7, status: "confirmed" }));
    await submit();
    const [first, second] = posts().map(([, init]) => new Headers(init.headers).get("Idempotency-Key"));
    expect(first).toBeTruthy();
    expect(second).toBe(first);
  });

  it("reloads the times and clears the choice when the slot was just taken", async () => {
    slotsOk();
    render(<VisitBooking apiUrl={API} />);
    await pickAndFill();
    fetchMock.mockResolvedValueOnce(json(409, { error: { code: "SLOT_TAKEN", message: "이미 예약된 시간입니다." } }));
    slotsOk(SLOTS.map((s) => (s.id === 7 ? { ...s, available: false } : s)));
    await submit();
    expect(await screen.findByText(/다른 시간을 선택해 주세요/)).toBeTruthy();
    expect(slotGets()).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "13:00", pressed: true })).toBeNull();
  });

  it("clears the error message once another time is picked", async () => {
    slotsOk();
    render(<VisitBooking apiUrl={API} />);
    await pickAndFill();
    fetchMock.mockResolvedValueOnce(json(409, { error: { code: "SLOT_TAKEN", message: "이미 예약된 시간입니다." } }));
    slotsOk(SLOTS.map((s) => (s.id === 7 ? { ...s, available: false } : s)));
    await submit();
    expect(await screen.findByText(/다른 시간을 선택해 주세요/)).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: /12\/11 \(금\)/ }));
    fireEvent.click(screen.getByRole("button", { name: "10:00" }));
    expect(screen.queryByText(/다른 시간을 선택해 주세요/)).toBeNull();
  });

  it("blocks a bad phone number or a missing consent before sending", async () => {
    slotsOk();
    render(<VisitBooking apiUrl={API} />);
    await pickAndFill();
    fireEvent.change(screen.getByLabelText(/연락처/), { target: { value: "123" } });
    await submit();
    expect(screen.getByText(/연락처 형식/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/연락처/), { target: { value: "01012345678" } });
    fireEvent.click(screen.getByLabelText(/개인정보 수집/)); // uncheck
    await submit();
    expect(screen.getByText(/개인정보 수집 · 이용에 동의/)).toBeTruthy();
    expect(posts()).toHaveLength(0);
  });
});

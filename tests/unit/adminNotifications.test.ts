import { describe, expect, it } from "vitest";
import { notificationLabel, summaryText, type AdminNotification, type NotificationSummary } from "@/lib/admin/notifications";

const n = (over: Partial<AdminNotification>): AdminNotification => ({
  status: "pending",
  attempts: 0,
  lastError: null,
  sentAt: null,
  ...over,
});

describe("notificationLabel", () => {
  it("sent", () => {
    expect(notificationLabel(n({ status: "sent", attempts: 1, sentAt: "2026-12-09T01:00:00Z" }))).toEqual({ text: "발송됨", detail: null });
  });
  it("pending and sending with no attempts are waiting", () => {
    expect(notificationLabel(n({ status: "pending" }))).toEqual({ text: "대기", detail: null });
    expect(notificationLabel(n({ status: "sending", attempts: 1 }))).toEqual({ text: "대기", detail: null });
  });
  it("pending and sending after attempts are retries with the last error", () => {
    expect(notificationLabel(n({ status: "pending", attempts: 2, lastError: "503 Service Unavailable" }))).toEqual({
      text: "재시도 2회",
      detail: "503 Service Unavailable",
    });
    expect(notificationLabel(n({ status: "pending", attempts: 1 }))).toEqual({ text: "재시도 1회", detail: null });
  });
  it("sending counts its own in-flight try, so attempts minus one are retries", () => {
    expect(notificationLabel(n({ status: "sending", attempts: 1 }))).toEqual({ text: "대기", detail: null });
    expect(notificationLabel(n({ status: "sending", attempts: 3, lastError: "503 Service Unavailable" }))).toEqual({
      text: "재시도 2회",
      detail: "503 Service Unavailable",
    });
  });
  it("failed shows the last error", () => {
    expect(notificationLabel(n({ status: "failed", attempts: 5, lastError: "MAX_ATTEMPTS" }))).toEqual({ text: "실패", detail: "5번 모두 실패" });
  });
  it("failed keeps the provider error after the Korean MAX_ATTEMPTS text", () => {
    expect(notificationLabel(n({ status: "failed", attempts: 5, lastError: "MAX_ATTEMPTS (503 Service Unavailable)" }))).toEqual({
      text: "실패",
      detail: "5번 모두 실패 · 503 Service Unavailable",
    });
  });
  it("other error strings pass through unchanged", () => {
    expect(notificationLabel(n({ status: "failed", attempts: 1, lastError: "422 validation_error" }))).toEqual({
      text: "실패",
      detail: "422 validation_error",
    });
  });
  it("skipped by daily cap", () => {
    expect(notificationLabel(n({ status: "skipped", lastError: "DAILY_CAP" }))).toEqual({ text: "건너뜀(하루 상한)", detail: null });
  });
  it("skipped for other reasons shows the code", () => {
    expect(notificationLabel(n({ status: "skipped", lastError: "STALE" }))).toEqual({ text: "건너뜀", detail: "24시간 지남" });
    expect(notificationLabel(n({ status: "skipped", lastError: "BOOKING_CANCELLED" }))).toEqual({ text: "건너뜀", detail: "취소된 예약" });
  });
  it("null is a dash", () => {
    expect(notificationLabel(null)).toEqual({ text: "—", detail: null });
  });
});

describe("summaryText", () => {
  const base: NotificationSummary = {
    enabled: true,
    dailyCap: 50,
    today: { sent: 3, pending: 1, failed: 0, skipped: 2 },
    remainingToday: 47,
  };
  it("renders the enabled line", () => {
    expect(summaryText(base)).toBe("오늘 알림: 발송 3 · 대기 1 · 실패 0 · 건너뜀 2 · 남은 한도 47/50");
  });
  it("renders the disabled line", () => {
    expect(summaryText({ ...base, enabled: false })).toBe("알림 꺼짐(설정 없음)");
  });
});

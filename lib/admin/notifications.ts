export type AdminNotification = {
  status: "pending" | "sending" | "sent" | "failed" | "skipped";
  attempts: number;
  lastError: string | null;
  sentAt: string | null;
};

export type NotificationSummary = {
  enabled: boolean;
  dailyCap: number;
  today: { sent: number; pending: number; failed: number; skipped: number };
  remainingToday: number;
};

export function notificationLabel(n: AdminNotification | null): { text: string; detail: string | null } {
  if (!n) return { text: "—", detail: null };
  switch (n.status) {
    case "sent":
      return { text: "발송됨", detail: null };
    case "failed":
      return { text: "실패", detail: n.lastError };
    case "skipped":
      return n.lastError === "DAILY_CAP"
        ? { text: "건너뜀(하루 상한)", detail: null }
        : { text: "건너뜀", detail: n.lastError };
    default:
      {
        // A claim increments attempts, so an in-flight send has already counted its own try.
        const retries = n.status === "sending" ? n.attempts - 1 : n.attempts;
        return retries >= 1 ? { text: `재시도 ${retries}회`, detail: n.lastError } : { text: "대기", detail: null };
      }
  }
}

export function summaryText(s: NotificationSummary): string {
  if (!s.enabled) return "알림 꺼짐(설정 없음)";
  const t = s.today;
  return `오늘 알림: 발송 ${t.sent} · 대기 ${t.pending} · 실패 ${t.failed} · 건너뜀 ${t.skipped} · 남은 한도 ${s.remainingToday}/${s.dailyCap}`;
}

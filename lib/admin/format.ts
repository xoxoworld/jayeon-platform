const dateTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** "2026. 12. 07. 14:05" in KST, independent of the server's timezone. */
export function formatKst(iso: string): string {
  return dateTime.format(new Date(iso));
}

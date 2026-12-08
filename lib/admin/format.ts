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

const visitParts = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "2-digit",
  day: "2-digit",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const kstParts = (iso: string) =>
  Object.fromEntries(visitParts.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));

/** "12/10(목) 10:00" in KST: visit times. */
export function formatKstVisit(iso: string): string {
  const p = kstParts(iso);
  return `${p.month}/${p.day}(${p.weekday}) ${p.hour}:${p.minute}`;
}

/** "12/08 14:02" in KST: when a visit was cancelled. */
export function formatKstShort(iso: string): string {
  const p = kstParts(iso);
  return `${p.month}/${p.day} ${p.hour}:${p.minute}`;
}

const dayParts = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  weekday: "short",
});

/** "2026-12-10(목)" in KST: the date a slot is grouped under. */
export function formatKstDay(iso: string): string {
  const p = Object.fromEntries(dayParts.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}(${p.weekday})`;
}

/** "10:00" in KST. */
export function formatKstTime(iso: string): string {
  const p = kstParts(iso);
  return `${p.hour}:${p.minute}`;
}

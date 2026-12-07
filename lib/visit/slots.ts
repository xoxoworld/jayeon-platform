import type { DayGroup, Slot } from "./types";

// Always Korean time: visits happen in Korea, whatever the visitor's computer is set to.
const parts = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  weekday: "short",
});
const WEEKDAY_KO: Record<string, string> = { Sun: "일", Mon: "월", Tue: "화", Wed: "수", Thu: "목", Fri: "금", Sat: "토" };

function kst(iso: string) {
  const p = Object.fromEntries(parts.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, month: Number(p.month), day: Number(p.day), time: `${p.hour}:${p.minute}`, weekday: WEEKDAY_KO[p.weekday!]! };
}

export function groupSlotsByKstDate(slots: Slot[]): DayGroup[] {
  const days = new Map<string, DayGroup>();
  for (const s of [...slots].sort((a, b) => a.startsAt.localeCompare(b.startsAt))) {
    const k = kst(s.startsAt);
    let day = days.get(k.date);
    if (!day) {
      day = { date: k.date, label: `${k.month}/${k.day} (${k.weekday})`, slots: [], hasAvailable: false };
      days.set(k.date, day);
    }
    day.slots.push({ ...s, time: k.time });
    if (s.available) day.hasAvailable = true;
  }
  return [...days.values()];
}

/** "12월 10일(목) 13:00" */
export function formatConfirmedAt(startsAt: string): string {
  const k = kst(startsAt);
  return `${k.month}월 ${k.day}일(${k.weekday}) ${k.time}`;
}

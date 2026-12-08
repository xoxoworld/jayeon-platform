export const SLOT_MINUTES = [30, 60, 90, 120] as const;

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * KST wall-clock date + time + length → API slot input with explicit +09:00 offsets.
 * Pure string/UTC arithmetic, so it does not depend on the server's timezone (Vercel runs in UTC).
 */
export function toSlotInput(date: string, time: string, minutes: number): { startsAt: string; endsAt: string } {
  if (!(SLOT_MINUTES as readonly number[]).includes(minutes)) throw new Error(`Unsupported slot length: ${minutes}`);
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) throw new Error("Invalid date or time");
  const [y, mo, da] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const [h, mi] = [Number(t[1]), Number(t[2])];
  // Treat the KST wall clock as UTC fields; adding minutes then handles day/month/year rollover.
  const end = new Date(Date.UTC(y, mo - 1, da, h, mi + minutes));
  const endDate = `${end.getUTCFullYear()}-${pad(end.getUTCMonth() + 1)}-${pad(end.getUTCDate())}`;
  return {
    startsAt: `${date}T${time}:00+09:00`,
    endsAt: `${endDate}T${pad(end.getUTCHours())}:${pad(end.getUTCMinutes())}:00+09:00`,
  };
}

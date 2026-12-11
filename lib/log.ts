/**
 * Structured server logs: one JSON object per line, so Vercel's log search can filter by field
 * (e.g. requestId, which visit-booking-api logs too). Never throws on odd values.
 */
type Fields = Record<string, unknown>;
type Level = "info" | "warn" | "error";

function toPlain(value: unknown, seen = new WeakSet<object>()): unknown {
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Error) {
    const { name, message, stack } = value;
    return { name, message, stack, ...(toPlain({ ...value }, seen) as Fields) };
  }
  if (value && typeof value === "object") {
    if (seen.has(value)) return "[Circular]";
    seen.add(value);
    if (Array.isArray(value)) return value.map((v) => toPlain(v, seen));
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toPlain(v, seen)]));
  }
  return value;
}

function emit(level: Level, msg: string, fields: Fields = {}) {
  const line = JSON.stringify(toPlain({ time: new Date().toISOString(), level, msg, ...fields }));
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const log = {
  info: (msg: string, fields?: Fields) => emit("info", msg, fields),
  warn: (msg: string, fields?: Fields) => emit("warn", msg, fields),
  error: (msg: string, fields?: Fields) => emit("error", msg, fields),
};

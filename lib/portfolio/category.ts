/** Normalizes the `?cat=` search param: unknown, empty or missing → "all". */
export function parseCategory(raw: string | string[] | undefined, known: string[]): string | "all" {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && known.includes(value) ? value : "all";
}

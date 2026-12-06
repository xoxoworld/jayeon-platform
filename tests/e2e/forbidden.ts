/**
 * Real company details (phone, email, CEO name, street) from the original site
 * must never be served. The strings themselves are kept out of the repository:
 * they come from FORBIDDEN_STRINGS ("|"-separated) in .env.local locally and a
 * GitHub Actions secret in CI. Without it the check is skipped, loudly.
 */
export function parseForbidden(raw: string | undefined): string[] {
  return (raw ?? "")
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function findForbidden(text: string, list: string[]): string[] {
  return list.filter((s) => text.includes(s));
}

export const FORBIDDEN = parseForbidden(process.env.FORBIDDEN_STRINGS);

// Runs the Supabase CLI with credentials from .env.supabase (never printed).
// Usage: node scripts/sb.mjs <supabase args...>   e.g. node scripts/sb.mjs db push
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";

function load(file) {
  if (!existsSync(file)) return {};
  const out = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && m[2]) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

const env = { ...process.env, ...load(".env.supabase") };
const args = process.argv.slice(2);
if (args[0] === "link" && !args.includes("--project-ref")) {
  const url = load(".env.local").NEXT_PUBLIC_SUPABASE_URL;
  args.push("--project-ref", new URL(url).hostname.split(".")[0]);
}
for (const k of ["SUPABASE_ACCESS_TOKEN", "SUPABASE_DB_PASSWORD"]) {
  if (!env[k]) console.error(`[sb] ${k} is empty in .env.supabase`);
}
const r = spawnSync("npx", ["supabase", ...args], { env, stdio: "inherit", shell: true });
process.exit(r.status ?? 1);

// CI only: map `supabase status -o json` (stdin) to the app's env var names
// and append them to $GITHUB_ENV. Accepts both legacy and new key names.
import { appendFileSync, readFileSync } from "node:fs";

const status = JSON.parse(readFileSync(0, "utf8"));
const pick = (...names) => names.map((n) => status[n]).find(Boolean);

const env = {
  NEXT_PUBLIC_SUPABASE_URL: pick("API_URL", "api_url"),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: pick("PUBLISHABLE_KEY", "ANON_KEY", "anon_key"),
  SUPABASE_SERVICE_ROLE_KEY: pick("SECRET_KEY", "SERVICE_ROLE_KEY", "service_role_key"),
};
for (const [k, v] of Object.entries(env)) {
  if (!v) throw new Error(`supabase status did not provide ${k}; keys: ${Object.keys(status).join(", ")}`);
}
appendFileSync(
  process.env.GITHUB_ENV,
  Object.entries(env).map(([k, v]) => `${k}=${v}`).join("\n") + "\n",
);
console.log("Supabase env exported:", Object.keys(env).join(", "));

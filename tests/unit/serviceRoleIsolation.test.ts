import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOTS = ["app", "lib", "components", "proxy.ts"];

function sourceFiles(p: string): string[] {
  let st;
  try {
    st = statSync(p);
  } catch {
    return [];
  }
  if (st.isFile()) return /\.(ts|tsx)$/.test(p) ? [p] : [];
  return readdirSync(p).flatMap((name) => sourceFiles(path.join(p, name)));
}

const files = ROOTS.flatMap(sourceFiles).map((f) => f.split(path.sep).join("/"));

describe("service role isolation", () => {
  it("only the inquiries route imports lib/supabase/admin", () => {
    const importers = files.filter((f) => /from\s+["'][^"']*lib\/supabase\/admin["']/.test(readFileSync(f, "utf8")));
    expect(importers).toEqual(["app/api/inquiries/route.ts"]);
  });

  it("SUPABASE_SERVICE_ROLE_KEY appears only in lib/supabase/admin.ts", () => {
    const users = files.filter((f) => readFileSync(f, "utf8").includes("SUPABASE_SERVICE_ROLE_KEY"));
    expect(users).toEqual(["lib/supabase/admin.ts"]);
  });
});

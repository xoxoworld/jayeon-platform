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
  it("only the inquiry and delivery routes import lib/supabase/admin", () => {
    const importers = files.filter((f) => /from\s+["'][^"']*lib\/supabase\/admin["']/.test(readFileSync(f, "utf8")));
    expect(importers.sort()).toEqual(["app/api/cron/forward-inquiries/route.ts", "app/api/inquiries/route.ts"]);
  });

  it("only works actions import lib/supabase/imageStore", () => {
    // Any import/require/dynamic-import line naming imageStore: alias, relative, side-effect or dynamic.
    const importLine = /\bfrom\s+["'][^"']*imageStore["']|\bimport\s+["'][^"']*imageStore["']|\b(?:import|require)\s*\(\s*["'][^"']*imageStore["']/;
    const importers = files.filter((f) => importLine.test(readFileSync(f, "utf8"))).sort();
    expect(importers).toEqual(["app/admin/(panel)/works/actions.ts", "app/admin/(panel)/works/photoActions.ts"]);
  });

  it("SUPABASE_SERVICE_ROLE_KEY appears only in admin.ts and imageStore.ts", () => {
    const users = files.filter((f) => readFileSync(f, "utf8").includes("SUPABASE_SERVICE_ROLE_KEY"));
    expect(users.sort()).toEqual(["lib/supabase/admin.ts", "lib/supabase/imageStore.ts"]);
  });
});

/**
 * Generates the production fill migration from supabase/seed/work-details.json.
 * Migrations cannot read JSON, so the values are written into SQL; a unit test
 * (tests/unit/workDetails.test.ts) checks the file matches the JSON.
 *
 * Usage: npx tsx scripts/gen-work-details-sql.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { buildWorkDetailsSql, parseWorkDetails } from "../lib/seed/workDetails";

const root = process.cwd();
const source = path.join(root, "supabase/seed/work-details.json");
const target = path.join(root, "supabase/migrations/20261213000003_seed_work_details.sql");

const details = parseWorkDetails(JSON.parse(readFileSync(source, "utf8")));
writeFileSync(target, buildWorkDetailsSql(details), "utf8");
console.log(`wrote ${path.relative(root, target)} (${details.length} works)`);

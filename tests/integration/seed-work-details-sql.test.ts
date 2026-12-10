import { execSync } from "node:child_process";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedDatabase } from "../../scripts/seed";
import { serviceClient } from "./helpers";

/**
 * Runs the generated prod-fill migration (20261213000003) against the local
 * seeded DB. `supabase db query` targets the local stack by default.
 */
const MIGRATION = "supabase/migrations/20261213000003_seed_work_details.sql";
const admin = serviceClient();
const DATES = "started_on, completed_on, status";

const runFill = () => execSync(`npx supabase db query -f ${MIGRATION}`, { stdio: "pipe", timeout: 120_000 });
const datesOf = async (legacyId: number) =>
  (await admin.from("works").select(DATES).eq("legacy_id", legacyId).single()).data;
const setRow = async (legacyId: number, values: Record<string, unknown>) => {
  const { error } = await admin.from("works").update(values).eq("legacy_id", legacyId);
  expect(error).toBeNull();
};

beforeEach(async () => {
  await seedDatabase(admin);
});

afterAll(async () => {
  await seedDatabase(admin); // leave the shared DB in its normal seeded state
});

describe("work details fill migration", () => {
  it("fills dates and status together when the seed row has none yet", async () => {
    // 5878 is in_progress in work-details.json; 5875 is completed.
    await setRow(5878, { started_on: null, completed_on: null, status: "completed" });
    await setRow(5875, { started_on: null, completed_on: null, status: "completed" });
    runFill();
    expect(await datesOf(5878)).toEqual({ started_on: "2026-10-12", completed_on: null, status: "in_progress" });
    expect(await datesOf(5875)).toEqual({ started_on: "2025-06-09", completed_on: "2025-07-25", status: "completed" });
  });

  it("leaves all three unchanged when an admin set completed_on before the JSON started_on", async () => {
    // JSON for 5871: started_on 2025-03-17 — filling it alone would break works_dates_order.
    await setRow(5871, { started_on: null, completed_on: "2025-01-01", status: "completed" });
    expect(() => runFill()).not.toThrow();
    expect(await datesOf(5871)).toEqual({ started_on: null, completed_on: "2025-01-01", status: "completed" });
  });
});

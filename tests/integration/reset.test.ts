import { createClient } from "@supabase/supabase-js";
import { afterAll, describe, expect, it } from "vitest";
import { FIXTURE_PREFIX } from "@/lib/seed/fixtures";
import { resetDemo, restoreDemoCredentials } from "../../scripts/reset";
import { anonClient, serviceClient } from "./helpers";

const admin = serviceClient();
const RUN = Date.now().toString(36);

const seedCount = async () =>
  (await admin.from("inquiries").select("id", { count: "exact", head: true }).eq("source", "seed")).count;

async function demoUserId() {
  const users = (await admin.auth.admin.listUsers({ perPage: 1000 })).data.users;
  return users.find((u) => u.email === process.env.DEMO_EMAIL)!.id;
}

afterAll(async () => {
  await admin.from("inquiries").delete().like("name", `${FIXTURE_PREFIX}${RUN}%`);
  await resetDemo(admin); // leave the shared DB in its normal seeded state
});

describe("resetDemo", () => {
  it("restores the 12 seed inquiries to their seeded status", async () => {
    await resetDemo(admin);
    const one = await admin.from("inquiries").select("id, status").eq("source", "seed").limit(1).single();
    const original = one.data!.status;
    await admin
      .from("inquiries")
      .update({ status: original === "closed" ? "new" : "closed" })
      .eq("id", one.data!.id);
    const result = await resetDemo(admin);
    expect(result.inquiries).toBe(12);
    expect(await seedCount()).toBe(12);
    const statuses = (await admin.from("inquiries").select("status").eq("source", "seed")).data!.map((r) => r.status);
    expect(statuses.filter((s) => s === "new")).toHaveLength(3);
    expect(statuses.filter((s) => s === "closed")).toHaveLength(3);
  });

  it("deletes public inquiries older than 7 days and keeps recent ones", async () => {
    const day = 24 * 3600 * 1000;
    const rows = [
      { name: `${FIXTURE_PREFIX}${RUN}old`, created_at: new Date(Date.now() - 8 * day).toISOString() },
      { name: `${FIXTURE_PREFIX}${RUN}new`, created_at: new Date(Date.now() - 1 * day).toISOString() },
    ].map((r) => ({ ...r, source: "public", phone: "010-0000-0000", detail: "테스트 문의 내용입니다." }));
    const ins = await admin.from("inquiries").insert(rows);
    expect(ins.error).toBeNull();
    await resetDemo(admin);
    const left = (await admin.from("inquiries").select("name").like("name", `${FIXTURE_PREFIX}${RUN}%`)).data!;
    expect(left.map((r) => r.name)).toEqual([`${FIXTURE_PREFIX}${RUN}new`]);
  });

  it("anon cannot execute reset_demo_data", async () => {
    const { error } = await anonClient().rpc("reset_demo_data", { p_inquiries: [], p_owner: null });
    expect(error).not.toBeNull();
  });
});

describe("restoreDemoCredentials", () => {
  it("restores a changed demo password", async () => {
    const id = await demoUserId();
    await admin.auth.admin.updateUserById(id, { password: `changed-${RUN}-x` });
    await restoreDemoCredentials(admin);
    const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false },
    });
    const { error } = await client.auth.signInWithPassword({
      email: process.env.DEMO_EMAIL!,
      password: process.env.DEMO_PASSWORD!,
    });
    expect(error).toBeNull();
  });
});

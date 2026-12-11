import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FIXTURE_PREFIX } from "@/lib/seed/fixtures";
import { anonClient, serviceClient } from "./helpers";
import { createTestUser } from "./users";

const admin = serviceClient();
const anon = anonClient();
const TAG = `${FIXTURE_PREFIX}pd-${Date.now().toString(36)}`;

type U = { id: string; client: SupabaseClient };
let owner: U, demo: U;
let seedWorkId: number;

const workBase = { category_slug: "steel", is_published: true };

function insertWork(client: SupabaseClient, suffix: string, extra: Record<string, unknown> = {}) {
  return client
    .from("works")
    .insert({ ...workBase, title: `${TAG}-${suffix}`, ...extra })
    .select("*")
    .single();
}

beforeAll(async () => {
  [owner, demo] = await Promise.all([createTestUser("owner", "rlspd"), createTestUser("demo", "rlspd")]);
  const seed = await admin
    .from("works")
    .insert({ ...workBase, title: `${TAG}-seed`, is_seed: true })
    .select("id")
    .single();
  if (seed.error) throw seed.error;
  seedWorkId = seed.data.id;
});

afterAll(async () => {
  await admin.from("works").delete().like("title", `${FIXTURE_PREFIX}%`);
  for (const u of [owner, demo]) if (u) await admin.auth.admin.deleteUser(u.id);
});

describe("regions", () => {
  it("has 66 rows readable by anon", async () => {
    const { data, error } = await anon.from("regions").select("code, sido, name, lat, lng");
    expect(error).toBeNull();
    expect(data).toHaveLength(66);
    expect(new Set(data!.map((r) => r.sido))).toEqual(new Set(["서울특별시", "경기도", "인천광역시"]));
    const count = (s: string) => data!.filter((r) => r.sido === s).length;
    expect([count("서울특별시"), count("경기도"), count("인천광역시")]).toEqual([25, 31, 10]);
    for (const r of data!) expect(r.code).toMatch(/^(seoul|gg|ic)-[a-z]+$/);
  });

  it("nobody but migrations writes regions", async () => {
    for (const c of [anon, owner.client, demo.client]) {
      const r = await c
        .from("regions")
        .insert({ code: "x-test", sido: "경기도", name: "x", lat: 0, lng: 0, sort_order: 999 });
      expect(r.error?.code).toBe("42501");
    }
  });
});

describe("works new columns", () => {
  it("owner writes every new column", async () => {
    const r = await insertWork(owner.client, "all", {
      region_code: "gg-suwon",
      status: "in_progress",
      started_on: "2026-04-01",
      scale: "연면적 약 330㎡",
      client_type: "company",
      summary: "수원 물류창고 신축",
      is_featured: true,
    });
    expect(r.error).toBeNull();
    expect(r.data).toMatchObject({
      region_code: "gg-suwon",
      status: "in_progress",
      started_on: "2026-04-01",
      scale: "연면적 약 330㎡",
      client_type: "company",
      summary: "수원 물류창고 신축",
      is_featured: true,
    });
  });

  it("defaults: status completed, is_featured false", async () => {
    const r = await insertWork(owner.client, "defaults");
    expect(r.error).toBeNull();
    expect(r.data).toMatchObject({ status: "completed", is_featured: false, region_code: null });
  });

  it("rejects in_progress with completed_on", async () => {
    const r = await insertWork(owner.client, "ipc", { status: "in_progress", completed_on: "2026-05-01" });
    expect(r.error?.code).toBe("23514");
  });

  it("rejects started_on after completed_on", async () => {
    const r = await insertWork(owner.client, "order", { started_on: "2026-06-01", completed_on: "2026-05-01" });
    expect(r.error?.code).toBe("23514");
  });

  it("rejects unknown region_code", async () => {
    const r = await insertWork(owner.client, "region", { region_code: "nowhere" });
    expect(r.error?.code).toBe("23503");
  });

  it("rejects scale over 40 chars and summary over 300", async () => {
    const s = await insertWork(owner.client, "scale", { scale: "가".repeat(41) });
    expect(s.error?.code).toBe("23514");
    const m = await insertWork(owner.client, "summary", { summary: "가".repeat(301) });
    expect(m.error?.code).toBe("23514");
  });

  it("rejects unknown client_type and status", async () => {
    const c = await insertWork(owner.client, "ct", { client_type: "alien" });
    expect(c.error?.code).toBe("23514");
    const s = await insertWork(owner.client, "st", { status: "paused" });
    expect(s.error?.code).toBe("23514");
  });

  it("demo cannot change new columns of a seed work", async () => {
    const upd = await demo.client.from("works").update({ summary: "x" }).eq("id", seedWorkId).select("id");
    expect(upd.data ?? []).toEqual([]);
  });
});

describe("anon visibility of works", () => {
  it("cannot read an unpublished work or a demo work by id, but can read a published one", async () => {
    const mk = async (suffix: string, extra: Record<string, unknown>) => {
      const r = await admin
        .from("works")
        .insert({ ...workBase, title: `${TAG}-${suffix}`, ...extra })
        .select("id")
        .single();
      if (r.error) throw r.error;
      return r.data.id as number;
    };
    const draftId = await mk("draft", { is_published: false });
    // works_set_owner overwrites is_demo on insert, so flag the row afterwards.
    const demoId = await mk("demo", { is_published: true });
    const flag = await admin.from("works").update({ is_demo: true }).eq("id", demoId);
    expect(flag.error).toBeNull();
    const publicId = await mk("public", { is_published: true });
    for (const id of [draftId, demoId]) {
      const r = await anon.from("works").select("id").eq("id", id);
      expect(r.error).toBeNull();
      expect(r.data).toEqual([]);
    }
    const ok = await anon.from("works").select("id").eq("id", publicId);
    expect(ok.data).toEqual([{ id: publicId }]);
  });
});

describe("works.location removal", () => {
  it("the legacy location column no longer exists", async () => {
    const res = await admin.from("works").select("location").limit(1);
    expect(res.error?.code).toBe("42703");
  });
});

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FIXTURE_PREFIX } from "@/lib/seed/fixtures";
import { anonClient, serviceClient } from "./helpers";
import { createTestUser } from "./users";

const admin = serviceClient();
const anon = anonClient();
// inquiries.name is limited to 30 chars: keep tag + suffix short.
const TAG = `${FIXTURE_PREFIX}r${Date.now().toString(36)}`;

type U = { id: string; client: SupabaseClient };
let owner: U, staff: U, demo: U, nobody: U;
let seedId: string;
let publicId: string;

const base = { phone: "010-0000-0000", detail: "테스트 문의 내용입니다." };

async function insertInquiry(source: "seed" | "public", suffix: string) {
  const r = await admin
    .from("inquiries")
    .insert({ ...base, source, name: `${TAG}-${suffix}` })
    .select("id")
    .single();
  if (r.error) throw r.error;
  return r.data.id as string;
}

beforeAll(async () => {
  [owner, staff, demo, nobody] = await Promise.all([
    createTestUser("owner", "rlsinq"),
    createTestUser("staff", "rlsinq"),
    createTestUser("demo", "rlsinq"),
    createTestUser(null, "rlsinq"),
  ]);
  seedId = await insertInquiry("seed", "seed");
  publicId = await insertInquiry("public", "public");
});

afterAll(async () => {
  await admin.from("inquiries").delete().like("name", `${TAG}%`);
  for (const u of [owner, staff, demo, nobody]) if (u) await admin.auth.admin.deleteUser(u.id);
});

describe("anon", () => {
  it("cannot select inquiries", async () => {
    const { data } = await anon.from("inquiries").select("id").eq("id", seedId);
    expect(data ?? []).toEqual([]);
  });

  it("cannot insert inquiries", async () => {
    const { error } = await anon.from("inquiries").insert({ ...base, source: "public", name: `${TAG}-anon` });
    expect(error).not.toBeNull();
  });
});

describe("demo", () => {
  it("sees only seed inquiries", async () => {
    expect((await demo.client.from("inquiries").select("id").eq("id", publicId)).data).toEqual([]);
    expect((await demo.client.from("inquiries").select("id").eq("id", seedId)).data).toHaveLength(1);
  });

  it("can change status and assignee of a seed inquiry", async () => {
    const { error } = await demo.client
      .from("inquiries")
      .update({ status: "consulting", assignee_id: owner.id })
      .eq("id", seedId);
    expect(error).toBeNull();
    const row = await admin.from("inquiries").select("status, assignee_id").eq("id", seedId).single();
    expect(row.data).toEqual({ status: "consulting", assignee_id: owner.id });
  });

  it("cannot update detail", async () => {
    const { error } = await demo.client.from("inquiries").update({ detail: "변조된 문의 내용입니다." }).eq("id", seedId);
    expect(error).not.toBeNull();
  });

  it("delete affects 0 rows", async () => {
    const { data } = await demo.client.from("inquiries").delete().eq("id", seedId).select("id");
    expect(data ?? []).toEqual([]);
    expect((await admin.from("inquiries").select("id").eq("id", seedId)).data).toHaveLength(1);
  });
});

describe("staff and owner", () => {
  it("staff sees public inquiries but delete affects 0 rows", async () => {
    expect((await staff.client.from("inquiries").select("id").eq("id", publicId)).data).toHaveLength(1);
    const { data } = await staff.client.from("inquiries").delete().eq("id", publicId).select("id");
    expect(data ?? []).toEqual([]);
  });

  it("owner can delete", async () => {
    const id = await insertInquiry("public", "odel");
    const { data } = await owner.client.from("inquiries").delete().eq("id", id).select("id");
    expect(data).toHaveLength(1);
  });
});

describe("user without profile", () => {
  it("is denied everything", async () => {
    expect((await nobody.client.from("inquiries").select("id")).data ?? []).toEqual([]);
    expect((await nobody.client.from("profiles").select("id")).data ?? []).toEqual([]);
  });
});

describe("status history", () => {
  it("direct status update writes a status note", async () => {
    const id = await insertInquiry("seed", "history");
    const { error } = await demo.client.from("inquiries").update({ status: "consulting" }).eq("id", id);
    expect(error).toBeNull();
    const notes = await admin
      .from("inquiry_notes")
      .select("kind, from_status, to_status, author_id")
      .eq("inquiry_id", id);
    expect(notes.data).toEqual([{ kind: "status", from_status: "new", to_status: "consulting", author_id: demo.id }]);
  });

  it("same-status update writes no note", async () => {
    const id = await insertInquiry("seed", "same");
    await demo.client.from("inquiries").update({ status: "new" }).eq("id", id);
    const notes = await admin.from("inquiry_notes").select("id").eq("inquiry_id", id);
    expect(notes.data).toEqual([]);
  });

  it("kind=status insert is rejected", async () => {
    const { error } = await demo.client.from("inquiry_notes").insert({
      inquiry_id: seedId,
      author_id: demo.id,
      kind: "status",
      body: "new → closed",
      from_status: "new",
      to_status: "closed",
    });
    expect(error).not.toBeNull();
  });

  it("insert with another author_id is rejected", async () => {
    const { error } = await demo.client
      .from("inquiry_notes")
      .insert({ inquiry_id: seedId, author_id: owner.id, kind: "note", body: "남의 이름" });
    expect(error).not.toBeNull();
  });
});

describe("notes", () => {
  it("demo note over 300 chars is rejected", async () => {
    const { error } = await demo.client
      .from("inquiry_notes")
      .insert({ inquiry_id: seedId, author_id: demo.id, kind: "note", body: "가".repeat(301) });
    expect(error).not.toBeNull();
  });

  it("staff note of 1000 chars is accepted", async () => {
    const { error } = await staff.client
      .from("inquiry_notes")
      .insert({ inquiry_id: seedId, author_id: staff.id, kind: "note", body: "가".repeat(1000) });
    expect(error).toBeNull();
  });

  it("demo note quota is 100 notes", async () => {
    const quotaInquiry = await insertInquiry("seed", "quota");
    const demoIds = (await admin.from("profiles").select("id").eq("role", "demo")).data!.map((p) => p.id);
    const { count } = await admin
      .from("inquiry_notes")
      .select("id", { count: "exact", head: true })
      .in("author_id", demoIds);
    const fill = 99 - (count ?? 0);
    if (fill > 0) {
      const rows = Array.from({ length: fill }, (_, i) => ({
        inquiry_id: quotaInquiry,
        author_id: demo.id,
        kind: "note",
        body: `fill ${i}`,
      }));
      const r = await admin.from("inquiry_notes").insert(rows);
      if (r.error) throw r.error;
    }
    const ok = await demo.client
      .from("inquiry_notes")
      .insert({ inquiry_id: quotaInquiry, author_id: demo.id, kind: "note", body: "99번째 다음" });
    expect(ok.error).toBeNull();
    const over = await demo.client
      .from("inquiry_notes")
      .insert({ inquiry_id: quotaInquiry, author_id: demo.id, kind: "note", body: "한도 초과" });
    expect(over.error).not.toBeNull();
    await admin.from("inquiries").delete().eq("id", quotaInquiry);
  });
});

describe("profiles", () => {
  it("demo reads all names but cannot update a role", async () => {
    const all = await demo.client.from("profiles").select("id, name, role").in("id", [owner.id, staff.id]);
    expect(all.data).toHaveLength(2);
    const upd = await demo.client.from("profiles").update({ role: "owner" }).eq("id", demo.id).select("id");
    expect(upd.data ?? []).toEqual([]);
    expect((await admin.from("profiles").select("role").eq("id", demo.id).single()).data!.role).toBe("demo");
  });

  it("owner can update a role", async () => {
    const upd = await owner.client.from("profiles").update({ role: "staff" }).eq("id", demo.id).select("id");
    expect(upd.data).toHaveLength(1);
    await admin.from("profiles").update({ role: "demo" }).eq("id", demo.id);
  });
});

describe("demo quota covers status changes", () => {
  it("blocks demo status changes once demo-authored history reaches 100 rows", async () => {
    const id = await insertInquiry("seed", "squota");
    const demoIds = (await admin.from("profiles").select("id").eq("role", "demo")).data!.map((p) => p.id);
    const { count } = await admin
      .from("inquiry_notes")
      .select("id", { count: "exact", head: true })
      .in("author_id", demoIds);
    const fill = 100 - (count ?? 0);
    if (fill > 0) {
      const rows = Array.from({ length: fill }, () => ({
        inquiry_id: id,
        author_id: demo.id,
        kind: "status",
        body: "new → closed",
        from_status: "new",
        to_status: "closed",
      }));
      const r = await admin.from("inquiry_notes").insert(rows);
      if (r.error) throw r.error;
    }
    const upd = await demo.client.from("inquiries").update({ status: "closed" }).eq("id", id).select("id");
    expect(upd.error).not.toBeNull();
    expect((await admin.from("inquiries").select("status").eq("id", id).single()).data!.status).toBe("new");
    await admin.from("inquiries").delete().eq("id", id);
  });
});

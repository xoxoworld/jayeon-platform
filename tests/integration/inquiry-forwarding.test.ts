import { afterAll, describe, expect, it } from "vitest";
import { FIXTURE_PREFIX } from "@/lib/seed/fixtures";
import { anonClient, serviceClient } from "./helpers";

const admin = serviceClient();
const RUN = Date.now().toString(36);
const NAME = `${FIXTURE_PREFIX}f${RUN}`;
let ipSeq = 0;

/** A public inquiry through submit_inquiry, as the API route saves it. */
async function submit(): Promise<string> {
  const { data, error } = await admin.rpc("submit_inquiry", {
    p_ip_hash: `${FIXTURE_PREFIX}fwd-${RUN}-${ipSeq++}`,
    p_name: NAME,
    p_phone: "010-0000-0000",
    p_category: "etc",
    p_area: null,
    p_detail: "전달 테스트 문의 내용입니다.",
    p_daily_max: 100000,
  });
  if (error) throw error;
  return data as string;
}

async function claim(id: string | null, limit = 5): Promise<{ id: string }[]> {
  const { data, error } = await admin.rpc("claim_inquiry_forwards", { p_id: id, p_limit: limit });
  if (error) throw error;
  return data as { id: string }[];
}

async function insertRow(fields: Record<string, unknown>): Promise<string> {
  const { data, error } = await admin
    .from("inquiries")
    .insert({ source: "public", name: NAME, phone: "010-0000-0000", detail: "전달 테스트 문의 내용입니다.", ...fields })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

afterAll(async () => {
  await admin.from("inquiries").delete().eq("name", NAME);
});

describe("inquiry forwarding state", () => {
  it("submit_inquiry stores public inquiries as pending and due now", async () => {
    const id = await submit();
    const { data } = await admin
      .from("inquiries")
      .select("forward_status, forward_attempts, forward_next_at")
      .eq("id", id)
      .single();
    expect(data).toMatchObject({ forward_status: "pending", forward_attempts: 0 });
    expect(Math.abs(new Date(data!.forward_next_at).getTime() - Date.now())).toBeLessThan(5_000);
  });

  it("a claim takes a due row once; a parallel claim gets nothing", async () => {
    const id = await submit();
    const [a, b] = await Promise.all([claim(id), claim(id)]);
    expect([a.length, b.length].sort()).toEqual([0, 1]);
    expect([...a, ...b][0]).toMatchObject({ id, forward_attempts: 0, name: NAME });
    const { data } = await admin.from("inquiries").select("forward_next_at").eq("id", id).single();
    const ahead = new Date(data!.forward_next_at).getTime() - Date.now();
    expect(ahead).toBeGreaterThan(100_000);
    expect(ahead).toBeLessThan(125_000);
  });

  it("rows that are not due, not pending, or seed are never claimed", async () => {
    const seed = await insertRow({ source: "seed" });
    const later = await insertRow({ forward_status: "pending", forward_next_at: new Date(Date.now() + 3_600_000).toISOString() });
    const sent = await insertRow({ forward_status: "sent", forward_next_at: null });
    const old = await insertRow({});
    for (const id of [seed, later, sent, old]) expect(await claim(id)).toEqual([]);
    const all = (await claim(null, 500)).map((r) => r.id);
    expect(all).not.toContain(seed);
    expect(all).not.toContain(later);
    expect(all).not.toContain(sent);
    expect(all).not.toContain(old);
  });

  it("anon cannot call claim_inquiry_forwards", async () => {
    const { error } = await anonClient().rpc("claim_inquiry_forwards", { p_id: null, p_limit: 5 });
    expect(error).not.toBeNull();
  });
});

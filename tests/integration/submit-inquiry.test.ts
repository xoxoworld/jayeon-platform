import { afterAll, describe, expect, it } from "vitest";
import { FIXTURE_PREFIX } from "@/lib/seed/fixtures";
import { anonClient, serviceClient } from "./helpers";
import { createTestUser } from "./users";

const admin = serviceClient();
const RUN = Date.now().toString(36);
const NAME = `${FIXTURE_PREFIX}s${RUN}`; // ≤ 30 chars
let ipSeq = 0;
const nextIp = () => `${FIXTURE_PREFIX}ip-${RUN}-${ipSeq++}`;

const args = (ip: string, detail = "테스트 문의 내용입니다.") => ({
  p_ip_hash: ip,
  p_name: NAME,
  p_phone: "010-0000-0000",
  p_category: "steel",
  p_area: null,
  p_detail: detail,
  p_daily_max: 100000,
});

const countMine = async () =>
  (await admin.from("inquiries").select("id", { count: "exact", head: true }).eq("name", NAME)).count ?? 0;

afterAll(async () => {
  await admin.from("inquiries").delete().eq("name", NAME);
  await admin.from("rate_limits").delete().like("ip_hash", `${FIXTURE_PREFIX}ip-${RUN}%`);
});

describe("submit_inquiry", () => {
  it("cannot be executed by anon or authenticated users", async () => {
    expect((await anonClient().rpc("submit_inquiry", args(nextIp()))).error).not.toBeNull();
    const owner = await createTestUser("owner", "submit");
    expect((await owner.client.rpc("submit_inquiry", args(nextIp()))).error).not.toBeNull();
    await admin.auth.admin.deleteUser(owner.id);
  });

  it("inserts a public inquiry with the service role and returns its id", async () => {
    const { data: id, error } = await admin.rpc("submit_inquiry", args(nextIp()));
    expect(error).toBeNull();
    const row = await admin.from("inquiries").select("source, status").eq("id", id).single();
    expect(row.data).toEqual({ source: "public", status: "new" });
  });

  it("fails with rate_limited on the 4th call in the window", async () => {
    const ip = nextIp();
    const before = await countMine();
    for (let i = 0; i < 3; i++) expect((await admin.rpc("submit_inquiry", args(ip))).error).toBeNull();
    const fourth = await admin.rpc("submit_inquiry", args(ip));
    expect(fourth.error?.message).toContain("rate_limited");
    expect(await countMine()).toBe(before + 3);
  });

  it("does not affect another ip", async () => {
    const ip = nextIp();
    for (let i = 0; i < 3; i++) await admin.rpc("submit_inquiry", args(ip));
    expect((await admin.rpc("submit_inquiry", args(nextIp()))).error).toBeNull();
  });

  it("does not count an invalid submission", async () => {
    const ip = nextIp();
    expect((await admin.rpc("submit_inquiry", args(ip, "짧음"))).error).not.toBeNull();
    for (let i = 0; i < 3; i++) expect((await admin.rpc("submit_inquiry", args(ip))).error).toBeNull();
  });

  it("enforces the daily cap across ips", async () => {
    const { data } = await admin.from("rate_limits").select("count").eq("ip_hash", "__global__");
    const used = data?.reduce((m, r) => Math.max(m, r.count), 0) ?? 0;
    const capped = await admin.rpc("submit_inquiry", { ...args(nextIp()), p_daily_max: used });
    expect(capped.error?.message).toContain("rate_limited");
  });
});

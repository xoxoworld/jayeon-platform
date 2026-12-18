import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FIXTURE_PREFIX } from "@/lib/seed/fixtures";
import { serviceClient } from "./helpers";

// after() needs a request scope: capture its callbacks and run them by hand.
const scheduled: (() => unknown)[] = [];
vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: (fn: () => unknown) => void scheduled.push(fn),
}));

const { POST } = await import("@/app/api/inquiries/route");
const { GET } = await import("@/app/api/cron/forward-inquiries/route");

const admin = serviceClient();
const RUN = Date.now().toString(36);
const NAME = `${FIXTURE_PREFIX}c${RUN}`;
const SQ = "https://sq.test";
const SECRET = "it-cron-secret";
let ipSeq = 0;

/** What the fake sitequote answers next; Supabase calls pass through to the real fetch. */
let answer: () => Promise<Response> = async () => new Response("{}", { status: 201 });
const realFetch = globalThis.fetch;
const sqCalls: string[] = [];
const fakeFetch: typeof fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  if (url.startsWith(SQ)) {
    sqCalls.push(url);
    return answer();
  }
  return realFetch(input, init);
};

async function submitThroughRoute(): Promise<string> {
  const res = await POST(
    new Request("http://localhost/api/inquiries", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": `${FIXTURE_PREFIX}cron-${RUN}-${ipSeq++}` },
      body: JSON.stringify({ name: NAME, phone: "010-0000-0000", category: "etc", detail: "전달 통합 테스트 문의입니다.", agree: true }),
    }),
  );
  expect(res.status).toBe(201);
  const { data } = await admin.from("inquiries").select("id").eq("name", NAME).order("created_at", { ascending: false }).limit(1).single();
  return data!.id as string;
}

/** Runs what the route scheduled with after(). */
async function runScheduled() {
  const jobs = scheduled.splice(0);
  await Promise.all(jobs.map((fn) => fn()));
}

const state = async (id: string) =>
  (await admin.from("inquiries").select("forward_status, forward_attempts, forward_next_at, forward_error, forwarded_at").eq("id", id).single()).data!;

const cron = (key = SECRET) => GET(new Request(`http://localhost/api/cron/forward-inquiries?key=${key}`));

beforeAll(async () => {
  await admin.from("inquiries").delete().like("name", `${FIXTURE_PREFIX}c%`);
});
beforeEach(() => {
  scheduled.length = 0;
  sqCalls.length = 0;
  answer = async () => new Response("{}", { status: 201 });
  vi.stubGlobal("fetch", fakeFetch);
  vi.stubEnv("SITEQUOTE_API_URL", SQ);
  vi.stubEnv("SITEQUOTE_INTEGRATION_KEY", "sq_test");
  vi.stubEnv("FORWARD_CRON_SECRET", SECRET);
  vi.stubEnv("RATE_LIMIT_SALT", process.env.RATE_LIMIT_SALT || "it-salt");
  vi.stubEnv("RATE_LIMIT_DAILY_MAX", "100000");
});
afterAll(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await admin.from("inquiries").delete().eq("name", NAME);
});

describe("delivery to sitequote against the database", () => {
  it("201 from sitequote marks the inquiry sent", async () => {
    const id = await submitThroughRoute();
    await runScheduled();
    expect(sqCalls).toEqual([`${SQ}/v1/integrations/inquiries`]);
    const s = await state(id);
    expect(s).toMatchObject({ forward_status: "sent", forward_attempts: 1, forward_next_at: null, forward_error: null });
    expect(s.forwarded_at).not.toBeNull();
  });

  it("422 marks it failed with http_422", async () => {
    answer = async () => new Response("{}", { status: 422 });
    const id = await submitThroughRoute();
    await runScheduled();
    expect(await state(id)).toMatchObject({ forward_status: "failed", forward_attempts: 1, forward_error: "http_422" });
  });

  it("503 leaves it pending, attempt 1, due in about 5 minutes", async () => {
    answer = async () => new Response("{}", { status: 503 });
    const id = await submitThroughRoute();
    await runScheduled();
    const s = await state(id);
    expect(s).toMatchObject({ forward_status: "pending", forward_attempts: 1, forward_error: "http_503" });
    const ahead = new Date(s.forward_next_at).getTime() - Date.now();
    expect(ahead).toBeGreaterThan(4 * 60_000);
    expect(ahead).toBeLessThan(6 * 60_000);
  });

  it("a timeout leaves it pending with error timeout", async () => {
    answer = async () => {
      throw new DOMException("timed out", "TimeoutError");
    };
    const id = await submitThroughRoute();
    await runScheduled();
    expect(await state(id)).toMatchObject({ forward_status: "pending", forward_attempts: 1, forward_error: "timeout" });
  });

  it("the cron URL sends what is due and leaves the rest", async () => {
    answer = async () => new Response("{}", { status: 503 });
    const due = await submitThroughRoute();
    const later = await submitThroughRoute();
    await runScheduled();
    await admin.from("inquiries").update({ forward_next_at: new Date(Date.now() - 1000).toISOString() }).eq("id", due);
    answer = async () => new Response("{}", { status: 200 });
    const res = await cron();
    expect(res.status).toBe(200);
    expect((await res.json()).due).toBeGreaterThanOrEqual(1);
    // The answer comes first; the sends run after it.
    expect(await state(due)).toMatchObject({ forward_status: "pending", forward_attempts: 1 });
    await runScheduled();
    expect(await state(due)).toMatchObject({ forward_status: "sent", forward_attempts: 2 });
    expect(await state(later)).toMatchObject({ forward_status: "pending", forward_attempts: 1 });
  });

  it("with nothing due the cron URL makes no call to sitequote", async () => {
    // Drain anything due (this run's rows, or leftovers in the local DB) first.
    for (let i = 0; i < 20 && (await (await cron()).json()).due > 0; i++) await runScheduled();
    sqCalls.length = 0;
    const res = await cron();
    expect(await res.json()).toEqual({ due: 0 });
    await runScheduled();
    expect(sqCalls).toEqual([]);
  });

  it("a wrong key is 404 and claims nothing", async () => {
    const id = await submitThroughRoute();
    scheduled.length = 0;
    expect((await cron("wrong")).status).toBe(404);
    expect(await state(id)).toMatchObject({ forward_status: "pending", forward_attempts: 0 });
  });

  it("a public inquiry from before this release (forward_status null) is never sent", async () => {
    const { data } = await admin
      .from("inquiries")
      .insert({ source: "public", name: NAME, phone: "010-0000-0000", detail: "배포 전에 들어온 문의입니다." })
      .select("id")
      .single();
    await cron();
    await runScheduled();
    expect(await state(data!.id)).toMatchObject({ forward_status: null, forward_attempts: 0 });
  });

  it("without sitequote settings nothing is claimed and the inquiry stays pending", async () => {
    vi.stubEnv("SITEQUOTE_INTEGRATION_KEY", "");
    const id = await submitThroughRoute();
    await runScheduled();
    expect(sqCalls).toEqual([]);
    expect(await state(id)).toMatchObject({ forward_status: "pending", forward_attempts: 0 });
  });
});

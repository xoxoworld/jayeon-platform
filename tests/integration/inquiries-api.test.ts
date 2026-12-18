import { afterAll, describe, expect, it, vi } from "vitest";
import { FIXTURE_PREFIX } from "@/lib/seed/fixtures";

// after() needs a request scope. Delivery is covered by forward-cron.test.ts; here it never runs.
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: () => {} }));
const { POST } = await import("@/app/api/inquiries/route");
import { serviceClient } from "./helpers";

const admin = serviceClient();
const RUN = Date.now().toString(36);
const NAME = `${FIXTURE_PREFIX}a${RUN}`;

vi.stubEnv("RATE_LIMIT_WINDOW_MAX", "2");
vi.stubEnv("RATE_LIMIT_DAILY_MAX", "100000");
vi.stubEnv("RATE_LIMIT_SALT", process.env.RATE_LIMIT_SALT || "it-salt");

const send = () =>
  POST(
    new Request("http://localhost/api/inquiries", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": `${FIXTURE_PREFIX}api-${RUN}` },
      body: JSON.stringify({
        name: NAME,
        phone: "010-0000-0000",
        category: "etc",
        detail: "통합 테스트 문의 내용입니다.",
        agree: true,
      }),
    }),
  );

afterAll(async () => {
  await admin.from("inquiries").delete().eq("name", NAME);
  vi.unstubAllEnvs();
});

describe("POST /api/inquiries against the database", () => {
  it("stores public inquiries and rate-limits the third request", async () => {
    expect((await send()).status).toBe(201);
    expect((await send()).status).toBe(201);
    const stored = await admin.from("inquiries").select("source").eq("name", NAME);
    expect(stored.data).toEqual([{ source: "public" }, { source: "public" }]);
    expect((await send()).status).toBe(429);
  });
});

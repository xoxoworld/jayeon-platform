import { describe, expect, it } from "vitest";
import { anonClient } from "./helpers";
import { createTestUser, type TestRole } from "./users";

function claims(token: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
}

async function tokenFor(role: TestRole | null): Promise<string> {
  const { client } = await createTestUser(role, "hook");
  const { data } = await client.auth.getSession();
  return data.session!.access_token;
}

describe("custom access token hook", () => {
  for (const role of ["owner", "staff", "demo"] as const) {
    it(`puts app_role=${role} in the access token`, async () => {
      expect(claims(await tokenFor(role)).app_role).toBe(role);
    });
  }

  it("adds no app_role when the user has no profile", async () => {
    expect(claims(await tokenFor(null)).app_role).toBeUndefined();
  });

  it("cannot be called by anon", async () => {
    const { error } = await anonClient().rpc("custom_access_token_hook", { event: {} });
    expect(error).not.toBeNull();
  });
});

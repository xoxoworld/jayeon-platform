import type { SupabaseClient, User } from "@supabase/supabase-js";
import { FIXTURE_PREFIX } from "./fixtures";

export type SeedAccount = { email: string; password: string; name: string; role: "owner" | "demo" };

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (see .env.example)`);
  return value;
}

export function accountsFromEnv(): { owner: SeedAccount; demo: SeedAccount } {
  return {
    owner: { email: required("OWNER_EMAIL"), password: required("OWNER_PASSWORD"), name: "김대표", role: "owner" },
    demo: { email: required("DEMO_EMAIL"), password: required("DEMO_PASSWORD"), name: "데모 관리자", role: "demo" },
  };
}

async function listAllUsers(client: SupabaseClient): Promise<User[]> {
  const all: User[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`list users: ${error.message}`);
    all.push(...data.users);
    if (data.users.length < 200) return all;
  }
}

/**
 * Makes sure the seed account for `a.role` exists with exactly the env email
 * and password, and returns its id. The account is found by role (oldest
 * non-test profile), not by email, so a demo visitor who changed the demo
 * email or password cannot hide the account from the reset.
 */
export async function ensureAccount(client: SupabaseClient, a: SeedAccount): Promise<string> {
  const users = await listAllUsers(client);
  const emailOf = new Map(users.map((u) => [u.id, u.email ?? ""]));
  const profiles = await client.from("profiles").select("id, created_at").eq("role", a.role).order("created_at");
  if (profiles.error) throw new Error(`read profiles: ${profiles.error.message}`);
  const existing = profiles.data.find((p) => !emailOf.get(p.id)?.startsWith(FIXTURE_PREFIX));

  if (existing) {
    const upd = await client.auth.admin.updateUserById(existing.id, {
      email: a.email,
      password: a.password,
      email_confirm: true,
    });
    if (upd.error) throw new Error(`restore ${a.role} account: ${upd.error.message}`);
    return existing.id;
  }

  let id = users.find((u) => u.email === a.email)?.id;
  if (!id) {
    const created = await client.auth.admin.createUser({ email: a.email, password: a.password, email_confirm: true });
    if (created.error) throw new Error(`create ${a.role} account: ${created.error.message}`);
    id = created.data.user.id;
  } else {
    const upd = await client.auth.admin.updateUserById(id, { password: a.password });
    if (upd.error) throw new Error(`update ${a.role} password: ${upd.error.message}`);
  }
  const profile = await client.from("profiles").upsert({ id, name: a.name, role: a.role });
  if (profile.error) throw new Error(`upsert ${a.role} profile: ${profile.error.message}`);
  return id;
}

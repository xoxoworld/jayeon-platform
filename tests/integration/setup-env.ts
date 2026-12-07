import { loadTestEnv } from "./test-db";

// Local Supabase from .env.test.local (see test-db.ts). In CI: env vars from `supabase status`.
loadTestEnv();

import { existsSync } from "node:fs";

// Locally: hosted dev project from .env.local. In CI: env vars from `supabase status`.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

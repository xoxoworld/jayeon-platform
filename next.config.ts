import type { NextConfig } from "next";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
// CI runs Supabase on 127.0.0.1. Next 16 refuses to optimize local-IP images
// unless allowed; remotePatterns still limits it to the Supabase storage path.
const isLocalSupabase = !!supabaseUrl && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(supabaseUrl);

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: supabaseUrl
      ? [new URL("/storage/v1/object/public/**", supabaseUrl)]
      : [],
    dangerouslyAllowLocalIP: isLocalSupabase,
  },
};

export default nextConfig;

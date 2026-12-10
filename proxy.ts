import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const WORK_ID = /^\/portfolio\/([1-9]\d{0,9})$/;

/**
 * Cache Components streams the first, uncached visit to an unprerendered /portfolio/[id] with a 200
 * before the page can call notFound(). Check the id here so an unknown one gets a real 404 status.
 * Fails open: on any error the page itself still renders its not-found UI.
 */
async function workIsPublic(id: string): Promise<boolean> {
  try {
    // RLS limits anon to published, non-demo works; !inner also requires at least one photo (what getWorks lists).
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/works?select=id,work_images!inner(id)&id=eq.${id}&limit=1`,
      { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! }, signal: AbortSignal.timeout(2_000) },
    );
    if (!res.ok) return true;
    return ((await res.json()) as unknown[]).length > 0;
  } catch {
    return true;
  }
}

async function portfolioDetail(request: NextRequest) {
  const match = WORK_ID.exec(request.nextUrl.pathname);
  if (match && (await workIsPublic(match[1]))) return NextResponse.next();
  return NextResponse.rewrite(new URL("/_not-found-work", request.url));
}

/**
 * Admin: refreshes the Supabase session cookie and redirects optimistically.
 * Real authorization happens in requireAdmin() and RLS.
 */
export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/portfolio/")) return portfolioDetail(request);
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet, headers) => {
          for (const { name, value } of toSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
          for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const isLogin = request.nextUrl.pathname === "/admin/login";

  if (!signedIn && !isLogin) return redirectKeepingCookies(request, response, "/admin/login");
  if (signedIn && isLogin && !request.nextUrl.searchParams.has("error")) {
    return redirectKeepingCookies(request, response, "/admin");
  }
  return response;
}

function redirectKeepingCookies(request: NextRequest, from: NextResponse, path: string) {
  const to = NextResponse.redirect(new URL(path, request.url));
  for (const c of from.cookies.getAll()) to.cookies.set(c);
  return to;
}

export const config = {
  matcher: ["/admin", "/admin/:path*", "/portfolio/:id"],
};

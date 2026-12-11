import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * /portfolio/[id] with an id that can never exist (non-numeric, 0, over 10 digits) gets a real 404 status.
 * Valid-looking unknown ids are left to the page (notFound(), streamed with noindex): no DB work here.
 */
function portfolioDetail(request: NextRequest) {
  if (/^\/portfolio\/[1-9]\d{0,9}$/.test(request.nextUrl.pathname)) return NextResponse.next();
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

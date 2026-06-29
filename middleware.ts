import { NextRequest, NextResponse } from "next/server";

/**
 * Edge middleware: attaches a request id and security headers to every response.
 * Runs at the edge before the function executes — a small "beyond basics" touch.
 */
export function middleware(req: NextRequest) {
  const requestId = crypto.randomUUID();
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-request-id", requestId);

  const res = NextResponse.next({ request: { headers: requestHeaders } });

  res.headers.set("x-request-id", requestId);
  res.headers.set("x-content-type-options", "nosniff");
  res.headers.set("x-frame-options", "DENY");
  res.headers.set("referrer-policy", "strict-origin-when-cross-origin");
  res.headers.set("permissions-policy", "camera=(), microphone=(), geolocation=()");
  res.headers.set(
    "content-security-policy",
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'",
  );
  res.headers.set("strict-transport-security", "max-age=63072000; includeSubDomains; preload");

  return res;
}

export const config = {
  // Skip static assets; run on app + API routes.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

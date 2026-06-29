import { NextResponse } from "next/server";
import { authenticateTenant, type AuthContext, AuthError } from "@/lib/auth";

/**
 * Authenticate a public API request by its API key. Returns the tenant context,
 * or a 401 NextResponse the route should return directly.
 */
export async function requireTenant(
  req: Request,
): Promise<{ auth: AuthContext } | { response: NextResponse }> {
  try {
    const auth = await authenticateTenant(req);
    return { auth };
  } catch (err) {
    if (err instanceof AuthError) {
      return { response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
    }
    console.error("auth error:", err);
    return { response: NextResponse.json({ error: "auth failed" }, { status: 500 }) };
  }
}

export function regionOf(req: Request): string | null {
  return (
    req.headers.get("x-vercel-id")?.split(":")[0] ??
    process.env.AWS_REGION ??
    process.env.NEXT_PUBLIC_REGION_LABEL ??
    null
  );
}

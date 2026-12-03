import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { completeGoogleSignIn } from "@/lib/auth/server";
import { isLocale, LOCALE_COOKIE } from "@/i18n";

export const dynamic = "force-dynamic";

/**
 * Google OAuth return address (via Supabase Auth, PKCE). The one-time code is
 * exchanged on the server; the app then decides whether the account may enter.
 * No user-controlled "next" URL is accepted (prevents open redirects).
 */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const to = (path: string) => NextResponse.redirect(new URL(path, req.url), { headers: { "Cache-Control": "no-store" } });
  if (!code || code.length > 512) return to("/login?error=auth.googleFailed");
  const res = await completeGoogleSignIn(code);
  if (!res.ok) return to(`/login?error=${encodeURIComponent(res.error)}`);
  if (isLocale(res.locale)) (await cookies()).set(LOCALE_COOKIE, res.locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  return to(res.role === "student" ? "/my" : "/dashboard");
}

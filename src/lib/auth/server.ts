import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { appMode, authConfig } from "@/lib/config";
import { getBackend, getDemoBackend, supabaseServerClient } from "@/lib/backend";
import { DEMO_ACCOUNTS } from "@/lib/demo/seed";
import { SupabaseRepo } from "@/lib/db/supabase-repo";
import type { Repo } from "@/lib/db/repo";
import { emailDomainAllowed } from "./domains";
import { AppError } from "@/lib/errors";
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE } from "@/i18n";
import { clearRateLimit, rateLimit } from "@/lib/rate-limit";
import type { Ctx } from "@/lib/services/core";
import type { Locale, SessionUser } from "@/lib/types";
import { DEMO_SESSION_COOKIE, DEMO_SESSION_TTL_SECONDS, safeEqual, signSession, verifySession } from "./demo-session";

export const DEMO_PASSWORD = () => process.env.DEMO_PASSWORD || "demo-2026";

export async function getLocale(): Promise<Locale> {
  const v = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(v) ? v : DEFAULT_LOCALE;
}

async function loadUser(profileId: string, repoOverride?: Repo): Promise<SessionUser | null> {
  const repo = repoOverride ?? (await getBackend()).repo;
  const profile = await repo.get("profiles", profileId);
  if (!profile) return null;
  let studentId: string | null = null;
  if (profile.role === "student") {
    studentId = (await repo.list("students", { eq: { profile_id: profile.id }, limit: 1 }))[0]?.id ?? null;
  }
  return { id: profile.id, role: profile.role, full_name: profile.full_name, email: profile.email, student_id: studentId };
}

/** Resolves the signed-in user once per request. Authorization is still enforced in every service call. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  if (appMode() === "demo") {
    const demo = await getDemoBackend();
    const uid = verifySession((await cookies()).get(DEMO_SESSION_COOKIE)?.value, demo.secret);
    return uid ? loadUser(uid) : null;
  }
  const supabase = await supabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return loadUser(data.user.id);
});

export const getCtx = cache(async (): Promise<Ctx | null> => {
  const user = await getSessionUser();
  if (!user) return null;
  const { repo, storage } = await getBackend();
  return { repo, storage, user, locale: await getLocale() };
});

/** For pages: redirects to /login when signed out. */
export async function requirePageCtx(roles?: SessionUser["role"][]): Promise<Ctx> {
  const ctx = await getCtx();
  if (!ctx) redirect("/login");
  if (roles && !roles.includes(ctx.user.role)) redirect(ctx.user.role === "student" ? "/my" : "/dashboard");
  return ctx;
}

/** For server actions and route handlers. */
export async function requireActionCtx(): Promise<Ctx> {
  const ctx = await getCtx();
  if (!ctx) throw new AppError("unauthenticated", "auth.sessionExpired");
  return ctx;
}

async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "local";
}

export async function signIn(email: string, password: string): Promise<{ ok: true; role: SessionUser["role"] } | { ok: false; error: string }> {
  if (!authConfig().password) return { ok: false, error: "auth.passwordDisabled" };
  const ip = await clientIp();
  const normalized = email.trim().toLowerCase();
  if (!rateLimit(`login:ip:${ip}`, 20, 60_000).ok || !rateLimit(`login:email:${normalized}`, 5, 60_000).ok) {
    return { ok: false, error: "auth.tooManyAttempts" };
  }
  if (appMode() === "demo") {
    const account = DEMO_ACCOUNTS.find((a) => a.email === normalized);
    const passwordOk = safeEqual(password, DEMO_PASSWORD());
    if (!account || !passwordOk) return { ok: false, error: "auth.invalidCredentials" };
    const demo = await getDemoBackend();
    const user = await loadUser(account.id);
    if (!user) return { ok: false, error: "auth.invalidCredentials" };
    (await cookies()).set(...demoCookie(signSession(account.id, demo.secret)));
    await demo.repo.insert("audit_logs", { actor_id: account.id, action: "auth.sign_in", entity: "profiles", entity_id: account.id, details: { mode: "demo" } });
    clearRateLimit(`login:email:${normalized}`);
    return { ok: true, role: user.role };
  }
  const supabase = await supabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: normalized, password });
  if (error || !data.user) return { ok: false, error: "auth.invalidCredentials" };
  await linkStudentRecord(supabase);
  const user = await loadUser(data.user.id, new SupabaseRepo(supabase));
  if (!user) {
    await supabase.auth.signOut();
    return { ok: false, error: "auth.forbidden" };
  }
  clearRateLimit(`login:email:${normalized}`);
  return { ok: true, role: user.role };
}

type SupabaseServer = Awaited<ReturnType<typeof supabaseServerClient>>;

/** Links a student portal account to the student record with the same verified email (see migration 0005). */
async function linkStudentRecord(supabase: SupabaseServer) {
  const { error } = await supabase.rpc("link_my_student");
  if (error) console.error("[auth] link_my_student failed", error.message);
}

const demoCookie = (value: string) =>
  [DEMO_SESSION_COOKIE, value, { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: DEMO_SESSION_TTL_SECONDS }] as const;

/** Public origin of this site for the OAuth redirect. SITE_URL wins; Supabase also checks it against its allow-list. */
async function siteOrigin(): Promise<string> {
  const configured = (process.env.SITE_URL ?? "").trim().replace(/\/+$/, "");
  if (/^https?:\/\/[^\s/]+$/i.test(configured)) return configured;
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000").split(",")[0].trim();
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  const proto = (h.get("x-forwarded-proto") ?? (local ? "http" : "https")).split(",")[0].trim();
  return `${proto === "http" ? "http" : "https"}://${host}`;
}

/** Step 1 of Google sign-in: returns Google's consent URL (PKCE; the verifier is kept in an httpOnly cookie). */
export async function startGoogleSignIn(): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const cfg = authConfig();
  if (appMode() === "demo" || !cfg.google) return { ok: false, error: "auth.googleNotConfigured" };
  if (!rateLimit(`login:ip:${await clientIp()}`, 20, 60_000).ok) return { ok: false, error: "auth.tooManyAttempts" };
  const supabase = await supabaseServerClient();
  const queryParams: Record<string, string> = { prompt: "select_account" };
  // A hint for Google's account chooser only; the server enforces the allow-list below.
  if (cfg.allowedDomains.length === 1) queryParams.hd = cfg.allowedDomains[0];
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await siteOrigin()}/auth/callback`, queryParams, skipBrowserRedirect: true },
  });
  if (error || !data.url) {
    console.error("[auth] Google sign-in could not start", error?.message);
    return { ok: false, error: "auth.googleFailed" };
  }
  return { ok: true, url: data.url };
}

/**
 * Step 2 (/auth/callback): exchanges the one-time code for a session, then
 * applies the app's rules. Staff accounts are accepted when they already have
 * the staff role. Students must use an allowed email domain and must match a
 * student record by verified email; otherwise they are signed out again.
 */
export async function completeGoogleSignIn(code: string): Promise<{ ok: true; role: SessionUser["role"]; locale: string | null } | { ok: false; error: string }> {
  if (appMode() === "demo") return { ok: false, error: "auth.googleNotConfigured" };
  const cfg = authConfig();
  const supabase = await supabaseServerClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return { ok: false, error: "auth.googleFailed" };
  const repo = new SupabaseRepo(supabase);
  const fail = async (key: string) => {
    await supabase.auth.signOut();
    return { ok: false as const, error: key };
  };
  const profile = await repo.get("profiles", data.user.id);
  if (!profile) return fail("auth.forbidden");
  const staff = profile.role === "admin" || profile.role === "lecturer";
  if (!staff && !emailDomainAllowed(data.user.email, cfg.allowedDomains)) return fail("auth.domainNotAllowed");
  if (!staff) await linkStudentRecord(supabase);
  const user = await loadUser(data.user.id, repo);
  if (!user) return fail("auth.forbidden");
  if (user.role === "student" && !user.student_id) return fail("auth.noStudentRecord");
  return { ok: true, role: user.role, locale: profile.locale };
}

/**
 * Demo mode only: a clearly labelled SIMULATION of "Sign in with Google".
 * Nothing is sent to Google. It follows the production rules: demo accounts
 * sign in directly; a fictional student whose record has this email but no
 * account yet is linked on first sign-in; anything else is refused.
 */
export async function demoGoogleSignIn(email: string): Promise<{ ok: true; role: SessionUser["role"] } | { ok: false; error: string }> {
  const cfg = authConfig();
  if (appMode() !== "demo" || !cfg.google) return { ok: false, error: "auth.googleNotConfigured" };
  if (!rateLimit(`login:ip:${await clientIp()}`, 20, 60_000).ok) return { ok: false, error: "auth.tooManyAttempts" };
  const normalized = email.trim().toLowerCase().slice(0, 254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return { ok: false, error: "validation.invalidEmail" };
  const demo = await getDemoBackend();
  let profileId = DEMO_ACCOUNTS.find((a) => a.email === normalized)?.id ?? (await demo.repo.list("profiles", { eq: { email: normalized }, limit: 1 }))[0]?.id ?? null;
  if (!profileId) {
    const student = (await demo.repo.list("students")).find((s) => s.email?.toLowerCase() === normalized && !s.profile_id);
    if (!student) return { ok: false, error: "auth.noStudentRecord" };
    if (!emailDomainAllowed(normalized, cfg.allowedDomains)) return { ok: false, error: "auth.domainNotAllowed" };
    const profile = await demo.repo.insert("profiles", { full_name: student.full_name, role: "student", locale: "uz", email: normalized });
    await demo.repo.update("students", student.id, { profile_id: profile.id });
    await demo.repo.insert("audit_logs", {
      actor_id: profile.id,
      action: "student.link_account",
      entity: "students",
      entity_id: student.id,
      details: { via: "verified_email", mode: "demo" },
    });
    profileId = profile.id;
  }
  const user = await loadUser(profileId);
  if (!user) return { ok: false, error: "auth.noStudentRecord" };
  if (user.role === "student" && !emailDomainAllowed(normalized, cfg.allowedDomains)) return { ok: false, error: "auth.domainNotAllowed" };
  if (user.role === "student" && !user.student_id) return { ok: false, error: "auth.noStudentRecord" };
  (await cookies()).set(...demoCookie(signSession(user.id, demo.secret)));
  await demo.repo.insert("audit_logs", { actor_id: user.id, action: "auth.sign_in", entity: "profiles", entity_id: user.id, details: { mode: "demo", method: "google_simulated" } });
  return { ok: true, role: user.role };
}

export async function signOut(): Promise<void> {
  if (appMode() === "demo") {
    (await cookies()).delete(DEMO_SESSION_COOKIE);
    return;
  }
  const supabase = await supabaseServerClient();
  await supabase.auth.signOut();
}

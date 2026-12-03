"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { LOCALE_COOKIE, isLocale } from "@/i18n";
import { getBackend, resetDemoData } from "@/lib/backend";
import { demoGoogleSignIn, getCtx, signIn, signOut, startGoogleSignIn } from "@/lib/auth/server";
import { appMode } from "@/lib/config";
import { isStaff } from "@/lib/services/core";
import type { ActionResult } from "@/lib/errors";

const YEAR = 60 * 60 * 24 * 365;

export async function signInAction(_prev: unknown, form: FormData): Promise<{ error?: string }> {
  const email = String(form.get("email") ?? "").slice(0, 254);
  const password = String(form.get("password") ?? "").slice(0, 256);
  if (!email || !password) return { error: "validation.required" };
  const res = await signIn(email, password);
  if (!res.ok) return { error: res.error };
  // Restore the user's saved language preference.
  await restoreLocale();
  redirect(res.role === "student" ? "/my" : "/dashboard");
}

async function restoreLocale() {
  const ctx = await getCtx();
  if (!ctx) return;
  const profile = await ctx.repo.get("profiles", ctx.user.id);
  if (profile && isLocale(profile.locale)) {
    (await cookies()).set(LOCALE_COOKIE, profile.locale, { path: "/", maxAge: YEAR, sameSite: "lax" });
  }
}

/** Real Google sign-in (production): sends the browser to Google's account chooser. */
export async function googleSignInAction(): Promise<{ error?: string }> {
  const res = await startGoogleSignIn();
  if (!res.ok) return { error: res.error };
  redirect(res.url);
}

/** Demo mode only: simulated Google sign-in (clearly labelled in the UI; nothing is sent to Google). */
export async function demoGoogleSignInAction(email: string): Promise<{ error?: string }> {
  const res = await demoGoogleSignIn(typeof email === "string" ? email : "");
  if (!res.ok) return { error: res.error };
  await restoreLocale();
  redirect(res.role === "student" ? "/my" : "/dashboard");
}

export async function signOutAction() {
  await signOut();
  redirect("/login");
}

/** Persists the interface language in a cookie and, when signed in, in the user's profile. */
export async function setLocaleAction(locale: string): Promise<ActionResult> {
  if (!isLocale(locale)) return { ok: false, error: "validation.invalidSelection" };
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: YEAR, sameSite: "lax" });
  const ctx = await getCtx();
  if (ctx) {
    try {
      await ctx.repo.update("profiles", ctx.user.id, { locale });
    } catch {
      // Cookie preference still applies.
    }
  }
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function setThemeAction(theme: string): Promise<ActionResult> {
  if (theme !== "light" && theme !== "dark") return { ok: false, error: "validation.invalidSelection" };
  (await cookies()).set("le_theme", theme, { path: "/", maxAge: YEAR, sameSite: "lax" });
  return { ok: true, data: undefined };
}

export async function resetDemoAction(): Promise<ActionResult> {
  const ctx = await getCtx();
  if (!ctx || !isStaff(ctx.user)) return { ok: false, error: "errors.forbidden" };
  if (appMode() !== "demo") return { ok: false, error: "errors.forbidden" };
  await resetDemoData();
  const { repo } = await getBackend();
  await repo.insert("audit_logs", { actor_id: ctx.user.id, action: "demo.reset", entity: "system", entity_id: null, details: null });
  revalidatePath("/", "layout");
  return { ok: true, data: undefined, message: "settings.resetDone" };
}

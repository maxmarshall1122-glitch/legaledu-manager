import "server-only";
import { parseDomainList } from "@/lib/auth/domains";
import { supabaseEnv } from "@/lib/env";

/**
 * Server-side configuration. Secrets (API keys, service keys) are read here and
 * never passed to client components; only booleans/limits leave the server.
 */
function int(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  const n = raw ? Number.parseInt(raw, 10) : fallback;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function supabaseConfigured(): boolean {
  return supabaseEnv().configured;
}

/** Set when Supabase variables are present but unusable; the app then shows a setup page instead of crashing. */
export function configProblem() {
  return supabaseEnv().problem;
}

export type AppMode = "supabase" | "demo";

export function appMode(): AppMode {
  return supabaseConfigured() ? "supabase" : "demo";
}

/** Mini-tests need the service-role key on Supabase (the engine works on the server after authorizing the student). */
export function testsConfigured(): boolean {
  return appMode() === "demo" || Boolean(supabaseServiceKey());
}

/** Server-only secret key (never sent to the browser). */
export function supabaseServiceKey(): string {
  return (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
}

export function uploadLimits() {
  return {
    maxFileBytes: int("MAX_UPLOAD_MB", 20, 1, 50) * 1024 * 1024,
    maxFilesPerSubmission: int("MAX_FILES_PER_SUBMISSION", 5, 1, 20),
  };
}

export function aiConfig() {
  return {
    anthropic: {
      configured: Boolean(process.env.ANTHROPIC_API_KEY),
      model: process.env.ANTHROPIC_MODEL || "claude-opus-5-5",
    },
    gemini: {
      configured: Boolean(process.env.GEMINI_API_KEY),
      model: process.env.GEMINI_MODEL || "gemini-2.5-pro",
    },
    timeoutMs: int("AI_TIMEOUT_SECONDS", 120, 10, 600) * 1000,
    dailyLimitPerUser: int("AI_DAILY_LIMIT", 30, 1, 1000),
    maxDocumentChars: int("AI_MAX_DOCUMENT_CHARS", 60000, 2000, 400000),
    assistant: {
      /** AI_ASSISTANT_FOR_STUDENTS=false hides the assistant from students (staff keep it). */
      studentsEnabled: (process.env.AI_ASSISTANT_FOR_STUDENTS ?? "true").trim().toLowerCase() !== "false",
      dailyLimitPerUser: int("AI_ASSISTANT_DAILY_LIMIT", 40, 1, 1000),
      provider: process.env.AI_ASSISTANT_PROVIDER === "gemini" ? ("gemini" as const) : ("anthropic" as const),
    },
  };
}

export function dataRetentionDays(): number | null {
  const raw = process.env.DATA_RETENTION_DAYS;
  if (!raw) return null;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Sign-in methods.
 *  - Google: real Google OAuth through Supabase when AUTH_GOOGLE_ENABLED=true
 *    (the provider must also be enabled in Supabase → Authentication → Providers).
 *    In demo mode a clearly labelled simulation is shown instead (no data goes to Google).
 *  - Password sign-in can be switched off with AUTH_PASSWORD_LOGIN=false, but only
 *    while Google sign-in is available (otherwise nobody could sign in).
 *  - ALLOWED_EMAIL_DOMAINS limits which Google accounts students may use.
 */
export function authConfig() {
  const demo = appMode() === "demo";
  const flag = (process.env.AUTH_GOOGLE_ENABLED ?? "").trim().toLowerCase();
  const google = demo ? flag !== "false" : flag === "true";
  const password = !google || (process.env.AUTH_PASSWORD_LOGIN ?? "").trim().toLowerCase() !== "false";
  return { google, googleSimulated: demo && google, password, allowedDomains: parseDomainList(process.env.ALLOWED_EMAIL_DOMAINS) };
}

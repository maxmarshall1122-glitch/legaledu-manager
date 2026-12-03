import { NextResponse } from "next/server";
import { aiConfig, appMode, authConfig, testsConfigured } from "@/lib/config";
import { supabaseEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * Deployment diagnostics. Reports only booleans, the backend mode and the
 * deployed commit — never secrets, keys, URLs or data — so it is safe to
 * expose publicly. Imports configuration only (no database, storage or
 * document parsers), so it still answers when another part of the app fails.
 */
export async function GET() {
  const env = supabaseEnv();
  const ai = aiConfig();
  return NextResponse.json(
    {
      ok: env.problem === null,
      mode: env.problem ? "misconfigured" : appMode(),
      problem: env.problem,
      supabase: { urlSet: Boolean(env.url), anonKeySet: Boolean(env.anonKey) },
      ai: { anthropic: ai.anthropic.configured, gemini: ai.gemini.configured },
      auth: env.problem ? null : { google: authConfig().google, password: authConfig().password, domainRestricted: authConfig().allowedDomains.length > 0 },
      miniTests: env.problem ? null : { ready: testsConfigured() },
      host: process.env.VERCEL ? "vercel" : "other",
      commit: (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7) || null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

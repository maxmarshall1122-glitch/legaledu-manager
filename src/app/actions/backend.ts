"use server";

import { act } from "./_act";
import { runBackendChecks, type CheckResult } from "@/lib/backend-check";
import { appMode, supabaseServiceKey } from "@/lib/config";
import { supabaseEnv } from "@/lib/env";
import { requireStaff } from "@/lib/services/core";

/** Settings → Backend check (staff only). Returns statuses only, never keys or data. */
export async function runBackendCheckAction() {
  return act(
    async (ctx): Promise<{ demo: boolean; results: CheckResult[] }> => {
      requireStaff(ctx);
      if (appMode() === "demo") return { demo: true, results: [] };
      const env = supabaseEnv();
      return { demo: false, results: await runBackendChecks({ url: env.url, anonKey: env.anonKey, serviceKey: supabaseServiceKey() }) };
    },
    { revalidate: [] },
  );
}

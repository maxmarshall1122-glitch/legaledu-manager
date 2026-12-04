/**
 * Checks a live Supabase backend for LegalEdu Manager:
 *
 *   npm run backend:check
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and
 * SUPABASE_SERVICE_ROLE_KEY from the environment, or from .env.local / .env in
 * the project folder. Prints one line per check with a hint for each problem.
 * Never prints keys. Exit code 1 when a check fails.
 */
import fs from "node:fs";
import path from "node:path";
import { CHECK_ORDER, runBackendChecks, type CheckId } from "../src/lib/backend-check";
import en from "../src/i18n/en";
import uz from "../src/i18n/uz";

function loadEnvFile(file: string) {
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = raw.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, "");
    process.env[m[1]] = v;
  }
}

async function main() {
  for (const f of [".env.local", ".env"]) loadEnvFile(path.resolve(f));
  const dict = process.argv.includes("--en") ? en : uz;
  const label = (id: CheckId) => dict.backendCheck.checks[id].label;
  const fix = (id: CheckId) => dict.backendCheck.checks[id].fix;

  const results = await runBackendChecks({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  });
  const mark = { ok: "✓", warn: "!", fail: "✗", skip: "·" } as const;
  console.log(`\n${dict.backendCheck.title}\n`);
  for (const r of results) {
    console.log(`  ${mark[r.status]} ${label(r.id)} — ${dict.backendCheck.status[r.status]}${r.detail ? ` (${r.detail})` : ""}`);
    if (r.status === "fail" || r.status === "warn") console.log(`      → ${fix(r.id)}`);
  }
  const failed = results.some((r) => r.status === "fail");
  const warned = results.some((r) => r.status === "warn");
  console.log(`\n${failed ? dict.backendCheck.someFailed : warned ? dict.backendCheck.warnings : dict.backendCheck.allOk}\n`);
  if (results.length !== CHECK_ORDER.length) throw new Error("internal: incomplete results");
  if (failed) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});

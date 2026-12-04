import "server-only";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { FileRepo } from "@/lib/db/file-repo";
import { SupabaseRepo } from "@/lib/db/supabase-repo";
import type { Repo } from "@/lib/db/repo";
import { DEMO_SEED_VERSION, buildDemoSeed } from "@/lib/demo/seed";
import { LocalFileStorage, SupabaseFileStorage, type FileStorage } from "@/lib/storage/storage";
import { appMode, configProblem } from "@/lib/config";
import { supabaseEnv } from "@/lib/env";

// ---------- Demo backend (local file + local private folder) ----------

interface DemoBackend {
  repo: FileRepo;
  storage: LocalFileStorage;
  secret: string;
}

const g = globalThis as unknown as { __legaleduDemo?: Promise<DemoBackend>; __legaleduSys?: { key: string; repo: Repo } };

function demoDir(): string {
  // Runtime-only location for demo data; excluded from build output tracing.
  // Serverless hosts (e.g. Vercel) have a read-only project directory: use the temp dir there.
  const fallback = process.env.VERCEL ? path.join(os.tmpdir(), "legaledu-demo") : path.join(process.cwd(), ".data");
  return path.resolve(/*turbopackIgnore: true*/ process.env.DEMO_DATA_DIR || fallback);
}

async function writeSeedFiles(storage: LocalFileStorage, files: Map<string, Uint8Array>) {
  for (const [key, bytes] of files) await storage.put(key, bytes);
}

/** Same seed date for every instance started on the same UTC day → identical demo data. */
function seedDate(): Date {
  const d = new Date();
  d.setUTCHours(9, 0, 0, 0);
  return d;
}

/**
 * Demo session-signing secret. DEMO_SESSION_SECRET wins. On Vercel without it,
 * all instances of one deployment derive the same secret from the (non-public)
 * project and deployment IDs, so a sign-in stays valid across instances.
 * Demo mode only, and its accounts already use a published password.
 */
function vercelDemoSecret(): string | null {
  const project = process.env.VERCEL_PROJECT_ID;
  const deployment = process.env.VERCEL_DEPLOYMENT_ID;
  if (!process.env.VERCEL || !project || !deployment) return null;
  return createHash("sha256").update(`legaledu-demo-session:${project}:${deployment}`).digest("hex");
}

async function initDemo(): Promise<DemoBackend> {
  const dir = demoDir();
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const dbFile = path.join(dir, "demo-db.json");
  const storage = new LocalFileStorage(path.join(dir, "files"));
  // Demo data written by an older version of the seed (other accounts, fewer tables) is replaced.
  const versionFile = path.join(dir, "seed-version");
  const current = fs.existsSync(versionFile) && fs.readFileSync(versionFile, "utf8").trim() === DEMO_SEED_VERSION;
  let repo: FileRepo;
  if (current && fs.existsSync(dbFile)) {
    repo = new FileRepo(dbFile);
  } else {
    const seed = await buildDemoSeed(seedDate());
    fs.rmSync(path.join(dir, "files"), { recursive: true, force: true });
    await writeSeedFiles(storage, seed.files);
    repo = new FileRepo(dbFile, seed.snapshot);
    fs.writeFileSync(versionFile, DEMO_SEED_VERSION, { mode: 0o600 });
  }
  const secretFile = path.join(dir, "session-secret");
  let secret = process.env.DEMO_SESSION_SECRET || vercelDemoSecret() || "";
  if (secret.length < 32) {
    if (!fs.existsSync(secretFile)) fs.writeFileSync(secretFile, randomBytes(32).toString("hex"), { mode: 0o600 });
    secret = fs.readFileSync(secretFile, "utf8").trim();
  }
  return { repo, storage, secret };
}

export function getDemoBackend(): Promise<DemoBackend> {
  if (configProblem()) return Promise.reject(new Error("Supabase configuration is invalid"));
  g.__legaleduDemo ??= initDemo();
  return g.__legaleduDemo;
}

/** Restores fictional seed data and deletes all demo uploads. Demo mode only. */
export async function resetDemoData(): Promise<void> {
  if (appMode() !== "demo") throw new Error("Not in demo mode");
  const demo = await getDemoBackend();
  const seed = await buildDemoSeed(seedDate());
  fs.rmSync(path.join(demoDir(), "files"), { recursive: true, force: true });
  await writeSeedFiles(demo.storage, seed.files);
  demo.repo.reset(seed.snapshot);
}

// ---------- Supabase backend ----------

/** Supabase client bound to the signed-in user's session cookies (RLS applies). */
export async function supabaseServerClient() {
  const cookieStore = await cookies();
  const { url, anonKey } = supabaseEnv();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component: cookies are refreshed by proxy.ts instead.
        }
      },
    },
  });
}

export async function getBackend(): Promise<{ repo: Repo; storage: FileStorage }> {
  // Never fall back to demo data when Supabase variables exist but are invalid.
  if (configProblem()) throw new Error("Supabase configuration is invalid");
  if (appMode() === "demo") {
    const d = await getDemoBackend();
    return { repo: d.repo, storage: d.storage };
  }
  const client = await supabaseServerClient();
  return { repo: new SupabaseRepo(client), storage: new SupabaseFileStorage(client) };
}

/**
 * Privileged repository used ONLY by the mini-test engine (src/lib/tests/engine.ts),
 * after it has authorized the signed-in student. In production it uses the
 * service-role key, which bypasses row-level security, so students never need
 * read access to questions, answer keys or other students' attempts. The key is
 * read on the server only and never sent to the browser.
 * Returns null in Supabase mode when SUPABASE_SERVICE_ROLE_KEY is not set.
 */
export async function getSystemRepo(): Promise<Repo | null> {
  if (configProblem()) throw new Error("Supabase configuration is invalid");
  if (appMode() === "demo") return (await getDemoBackend()).repo;
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (!key) return null;
  if (g.__legaleduSys?.key !== key) {
    const client = createClient(supabaseEnv().url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    g.__legaleduSys = { key, repo: new SupabaseRepo(client) };
  }
  return g.__legaleduSys.repo;
}



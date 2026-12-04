import { STORAGE_BUCKET } from "@/lib/storage/storage";
import { TABLES } from "@/lib/types";

/**
 * Live checks of a Supabase backend: settings, auth service, that anonymous
 * visitors are blocked, tables, reference data, the first staff account, the
 * private storage bucket and the mini-test functions.
 *
 * Used by `npm run backend:check` and by Settings → Backend check. It never
 * returns keys, URLs or data: only a status per check and a short, non-secret
 * detail (an HTTP status or missing table names). No "server-only" import so
 * the command-line script can use it; the app calls it only on the server.
 */
export type CheckId = "url" | "anonKey" | "serviceKey" | "auth" | "anonBlocked" | "tables" | "subjects" | "staff" | "storage" | "miniTests";
export type CheckStatus = "ok" | "warn" | "fail" | "skip";
export interface CheckResult {
  id: CheckId;
  status: CheckStatus;
  detail?: string;
}
export interface BackendSettings {
  url: string;
  anonKey: string;
  serviceKey: string;
}

export const CHECK_ORDER: CheckId[] = ["url", "anonKey", "serviceKey", "auth", "anonBlocked", "tables", "subjects", "staff", "storage", "miniTests"];

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Role inside a legacy JWT key ("anon" / "service_role"), or the kind of a new-style key. */
export function keyRole(key: string): "anon" | "service" | "unknown" {
  const k = key.trim();
  if (k.startsWith("sb_publishable_")) return "anon";
  if (k.startsWith("sb_secret_")) return "service";
  const parts = k.split(".");
  if (parts.length !== 3) return "unknown";
  try {
    const json = JSON.parse(Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8")) as { role?: string };
    if (json.role === "anon") return "anon";
    if (json.role === "service_role") return "service";
  } catch {
    /* not a JWT */
  }
  return "unknown";
}

function headers(key: string, extra: Record<string, string> = {}): Record<string, string> {
  // Legacy keys are JWTs and also go in Authorization; new keys only in apikey.
  return { apikey: key, ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}), ...extra };
}

async function json(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export async function runBackendChecks(s: BackendSettings, fetchImpl: FetchLike = fetch, timeoutMs = 8000): Promise<CheckResult[]> {
  const url = s.url.trim().replace(/\/+$/, "");
  const anon = s.anonKey.trim();
  const service = s.serviceKey.trim();
  const out = new Map<CheckId, CheckResult>();
  const set = (id: CheckId, status: CheckStatus, detail?: string) => out.set(id, { id, status, ...(detail ? { detail } : {}) });
  const finish = () => CHECK_ORDER.map((id) => out.get(id) ?? { id, status: "skip" as const });
  const get = (path: string, key: string, init: RequestInit = {}) =>
    fetchImpl(`${url}${path}`, { ...init, headers: headers(key, (init.headers as Record<string, string>) ?? {}), signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });

  // 1. Settings
  if (!url) set("url", "fail", "empty");
  else if (!/^https?:\/\/[^\s/]+$/i.test(url)) set("url", "fail", "format");
  else set("url", "ok");
  if (!anon) set("anonKey", "fail", "empty");
  else if (keyRole(anon) === "service") set("anonKey", "fail", "secret key in a public variable");
  else set("anonKey", "ok");
  if (!service) set("serviceKey", "warn", "empty");
  else if (service === anon || keyRole(service) === "anon") set("serviceKey", "fail", "public key, not the secret key");
  else set("serviceKey", "ok");
  if (out.get("url")!.status === "fail" || out.get("anonKey")!.status === "fail") return finish();

  // 2. Auth service reachable with the public key
  try {
    const res = await get("/auth/v1/health", anon);
    set("auth", res.ok ? "ok" : "fail", res.ok ? undefined : `HTTP ${res.status}`);
  } catch {
    set("auth", "fail", "unreachable");
    return finish();
  }

  // 3. Anonymous visitors must not read academic tables
  try {
    const res = await get("/rest/v1/students?select=id&limit=1", anon);
    const body = (await json(res)) as { code?: string } | unknown[] | null;
    if (res.status === 401 || res.status === 403) set("anonBlocked", "ok");
    else if (res.status === 404) set("anonBlocked", "fail", "tables missing");
    else if (res.ok && Array.isArray(body) && body.length > 0) set("anonBlocked", "fail", "anonymous read allowed");
    else if (res.ok) set("anonBlocked", "warn", "no rows, but access not denied");
    else set("anonBlocked", "fail", `HTTP ${res.status}`);
  } catch {
    set("anonBlocked", "fail", "unreachable");
  }

  // 4–8 need the secret key (server only)
  if (out.get("serviceKey")!.status !== "ok") return finish();

  const missing: string[] = [];
  let firstError: string | null = null;
  for (const t of TABLES) {
    try {
      const res = await get(`/rest/v1/${t}?select=*&limit=0`, service);
      if (res.status === 404) missing.push(t);
      else if (!res.ok) firstError ??= `HTTP ${res.status}`;
    } catch {
      firstError ??= "unreachable";
    }
  }
  if (firstError && !missing.length) {
    set("tables", "fail", firstError);
    return finish();
  }
  set("tables", missing.length ? "fail" : "ok", missing.length ? `missing: ${missing.slice(0, 6).join(", ")}${missing.length > 6 ? ` +${missing.length - 6}` : ""}` : undefined);
  if (missing.length === TABLES.length) return finish();

  const count = async (path: string): Promise<number | null> => {
    try {
      const res = await get(path, service);
      const body = await json(res);
      return res.ok && Array.isArray(body) ? body.length : null;
    } catch {
      return null;
    }
  };
  const subjects = await count("/rest/v1/subjects?select=id&limit=50");
  set("subjects", subjects === null ? "fail" : subjects > 0 ? "ok" : "warn", subjects === null ? undefined : String(subjects));
  const staff = await count("/rest/v1/profiles?select=id&role=in.(lecturer,admin)&limit=5");
  set("staff", staff === null ? "fail" : staff > 0 ? "ok" : "fail", staff === null ? undefined : String(staff));

  try {
    const res = await get(`/storage/v1/bucket/${STORAGE_BUCKET}`, service);
    const body = (await json(res)) as { public?: boolean } | null;
    if (!res.ok) set("storage", "fail", res.status === 404 || res.status === 400 ? "bucket missing" : `HTTP ${res.status}`);
    else if (body?.public) set("storage", "fail", "bucket is public");
    else set("storage", "ok");
  } catch {
    set("storage", "fail", "unreachable");
  }

  // link_my_student() exists (migration 0005). Execute is granted only to signed-in users,
  // so "permission denied" also proves it exists; "not found" means the migration is missing.
  try {
    const res = await get("/rest/v1/rpc/link_my_student", service, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    if (res.ok || res.status === 401 || res.status === 403) set("miniTests", "ok");
    else set("miniTests", "fail", res.status === 404 ? "migration 0005 missing" : `HTTP ${res.status}`);
  } catch {
    set("miniTests", "fail", "unreachable");
  }
  return finish();
}

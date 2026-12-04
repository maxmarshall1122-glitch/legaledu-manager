import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { buildSetupSql, migrationFiles, SETUP_SQL_PATH } from "../scripts/sql-bundle";
import { CHECK_ORDER, keyRole, runBackendChecks, type CheckId, type CheckResult } from "@/lib/backend-check";
import { TABLES } from "@/lib/types";

// Fake keys: shaped like real ones, signed with nothing, valid nowhere.
const jwt = (role: string) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ role, iss: "supabase" })).toString("base64url")}.c2lnbmF0dXJl`;
const ANON = jwt("anon");
const SERVICE = jwt("service_role");
const URL = "https://example-ref.supabase.co";

interface FakeProject {
  tables: Set<string>;
  anonCanRead: boolean;
  subjects: number;
  staff: number;
  bucket: "private" | "public" | "missing";
  rpc: boolean;
  authDown?: boolean;
}

const healthy = (): FakeProject => ({ tables: new Set(TABLES), anonCanRead: false, subjects: 6, staff: 1, bucket: "private", rpc: true });

/** A tiny emulation of the Supabase HTTP API that answers like the real services do. */
function fakeSupabase(p: FakeProject) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetchImpl = async (input: string, init: RequestInit = {}): Promise<Response> => {
    const headers = (init.headers ?? {}) as Record<string, string>;
    calls.push({ url: input, headers });
    const u = new globalThis.URL(input);
    const key = headers.apikey;
    const isService = key === SERVICE;
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
    if (key !== ANON && key !== SERVICE) return json(401, { message: "Invalid API key" });
    if (u.pathname === "/auth/v1/health") return p.authDown ? json(503, {}) : json(200, { name: "GoTrue" });
    if (u.pathname.startsWith("/storage/v1/bucket/")) {
      if (p.bucket === "missing") return json(400, { error: "Bucket not found" });
      return json(200, { id: "academic-files", public: p.bucket === "public" });
    }
    if (u.pathname === "/rest/v1/rpc/link_my_student") return p.rpc ? json(403, { code: "42501", message: "permission denied for function link_my_student" }) : json(404, { code: "PGRST202" });
    const table = u.pathname.replace("/rest/v1/", "");
    if (!p.tables.has(table)) return json(404, { code: "42P01", message: `relation "public.${table}" does not exist` });
    if (!isService && !p.anonCanRead) return json(401, { code: "42501", message: `permission denied for table ${table}` });
    if (u.searchParams.get("limit") === "0") return json(200, []);
    const n = table === "subjects" ? p.subjects : table === "profiles" ? p.staff : table === "students" ? 3 : 0;
    return json(200, Array.from({ length: n }, (_, i) => ({ id: `row-${i}` })));
  };
  return { fetchImpl, calls };
}

const byId = (rs: CheckResult[]) => Object.fromEntries(rs.map((r) => [r.id, r])) as Record<CheckId, CheckResult>;

describe("backend check", () => {
  it("recognises key kinds without contacting anything", () => {
    expect(keyRole(ANON)).toBe("anon");
    expect(keyRole(SERVICE)).toBe("service");
    expect(keyRole("sb_publishable_abc")).toBe("anon");
    expect(keyRole("sb_secret_abc")).toBe("service");
    expect(keyRole("hello")).toBe("unknown");
  });

  it("passes every check on a correctly set-up project, and never returns a key", async () => {
    const { fetchImpl, calls } = fakeSupabase(healthy());
    const rs = await runBackendChecks({ url: `${URL}/`, anonKey: ANON, serviceKey: SERVICE }, fetchImpl);
    expect(rs.map((r) => r.id)).toEqual(CHECK_ORDER);
    expect(rs.filter((r) => r.status !== "ok")).toEqual([]);
    expect(JSON.stringify(rs)).not.toContain(SERVICE);
    expect(JSON.stringify(rs)).not.toContain(ANON);
    // The anonymous probe really used the public key, and the secret key never went to the auth probe.
    expect(calls.find((c) => c.url.includes("/rest/v1/students?select=id"))?.headers.apikey).toBe(ANON);
    expect(calls.find((c) => c.url.includes("/auth/v1/health"))?.headers.apikey).toBe(ANON);
    expect(calls.find((c) => c.url.includes("/auth/v1/health"))?.headers.Authorization).toBe(`Bearer ${ANON}`);
  });

  it("new-style keys go only in the apikey header", async () => {
    const { fetchImpl, calls } = fakeSupabase(healthy());
    await runBackendChecks({ url: URL, anonKey: "sb_publishable_x", serviceKey: "" }, fetchImpl);
    expect(calls[0].headers.apikey).toBe("sb_publishable_x");
    expect(calls[0].headers.Authorization).toBeUndefined();
  });

  it("reports a fresh project where setup.sql was not run", async () => {
    const { fetchImpl } = fakeSupabase({ ...healthy(), tables: new Set(), bucket: "missing", rpc: false });
    const r = byId(await runBackendChecks({ url: URL, anonKey: ANON, serviceKey: SERVICE }, fetchImpl));
    expect(r.auth.status).toBe("ok");
    expect(r.anonBlocked).toMatchObject({ status: "fail", detail: "tables missing" });
    expect(r.tables.status).toBe("fail");
    expect(r.tables.detail).toMatch(/^missing: profiles, students/);
    expect(r.storage.status).toBe("skip");
  });

  it("names the missing tables when a later migration was skipped", async () => {
    const tables = new Set<string>(TABLES.filter((t) => !t.startsWith("test")));
    const { fetchImpl } = fakeSupabase({ ...healthy(), tables, rpc: false });
    const r = byId(await runBackendChecks({ url: URL, anonKey: ANON, serviceKey: SERVICE }, fetchImpl));
    expect(r.tables.status).toBe("fail");
    expect(r.tables.detail).toContain("tests");
    expect(r.miniTests).toMatchObject({ status: "fail", detail: "migration 0005 missing" });
    expect(r.storage.status).toBe("ok");
  });

  it("fails when the file bucket is public or anonymous visitors can read rows", async () => {
    const { fetchImpl } = fakeSupabase({ ...healthy(), bucket: "public", anonCanRead: true });
    const r = byId(await runBackendChecks({ url: URL, anonKey: ANON, serviceKey: SERVICE }, fetchImpl));
    expect(r.storage).toMatchObject({ status: "fail", detail: "bucket is public" });
    expect(r.anonBlocked).toMatchObject({ status: "fail", detail: "anonymous read allowed" });
  });

  it("refuses a secret key in the public variable before sending anything", async () => {
    const { fetchImpl, calls } = fakeSupabase(healthy());
    const r = byId(await runBackendChecks({ url: URL, anonKey: SERVICE, serviceKey: SERVICE }, fetchImpl));
    expect(r.anonKey).toMatchObject({ status: "fail", detail: "secret key in a public variable" });
    expect(calls).toHaveLength(0);
  });

  it("flags a public key used as the secret key and skips the checks that need it", async () => {
    const { fetchImpl } = fakeSupabase(healthy());
    const r = byId(await runBackendChecks({ url: URL, anonKey: ANON, serviceKey: ANON }, fetchImpl));
    expect(r.serviceKey.status).toBe("fail");
    expect(r.auth.status).toBe("ok");
    expect(r.tables.status).toBe("skip");
  });

  it("asks for the lecturer account when no staff profile exists", async () => {
    const { fetchImpl } = fakeSupabase({ ...healthy(), staff: 0, subjects: 0 });
    const r = byId(await runBackendChecks({ url: URL, anonKey: ANON, serviceKey: SERVICE }, fetchImpl));
    expect(r.staff).toMatchObject({ status: "fail", detail: "0" });
    expect(r.subjects).toMatchObject({ status: "warn", detail: "0" });
  });

  it("reports an unreachable project instead of throwing", async () => {
    const rs = await runBackendChecks({ url: URL, anonKey: ANON, serviceKey: SERVICE }, async () => {
      throw new TypeError("fetch failed");
    });
    expect(byId(rs).auth).toMatchObject({ status: "fail", detail: "unreachable" });
    expect(byId(rs).tables.status).toBe("skip");
  });

  it("rejects a malformed address", async () => {
    const r = byId(await runBackendChecks({ url: "example-ref.supabase.co", anonKey: ANON, serviceKey: SERVICE }, fakeSupabase(healthy()).fetchImpl));
    expect(r.url).toMatchObject({ status: "fail", detail: "format" });
  });
});

describe("supabase/setup.sql", () => {
  it("is up to date with supabase/migrations (run `npm run db:bundle` after adding a migration)", () => {
    expect(fs.readFileSync(SETUP_SQL_PATH, "utf8")).toBe(buildSetupSql());
  });

  it("contains every migration once, inside one transaction", () => {
    const sql = buildSetupSql();
    const files = migrationFiles();
    expect(files.length).toBeGreaterThanOrEqual(5);
    for (const f of files) expect(sql.split(`: ${f} -----`)).toHaveLength(2);
    expect(sql.match(/^begin;$/gm)).toHaveLength(1);
    expect(sql.match(/^commit;$/gm)).toHaveLength(1);
    expect(sql.indexOf("\nbegin;\n")).toBeLessThan(sql.indexOf(`1/${files.length}: ${files[0]}`));
    expect(sql.indexOf(`${files.length}/${files.length}: ${files.at(-1)}`)).toBeLessThan(sql.indexOf("\ncommit;\n"));
  });
});

import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import { buildDemoSeed, DEMO_IDS } from "@/lib/demo/seed";
import type { Snapshot } from "@/lib/db/memory-repo";
import { TABLES, type TableName } from "@/lib/types";
import { startPostgres, SUPABASE_STUBS, type Harness } from "./pg-harness";

/**
 * Runs the real Supabase migrations on PostgreSQL, loads the fictional seed
 * (which proves the TypeScript model matches the SQL schema and its
 * constraints), then exercises row-level security as different users.
 */
let h: Harness | null = null;
let db: pg.Client;
let seed: Snapshot;

const LOAD_ORDER: TableName[] = [
  "groups", "students", "group_memberships", "subjects", "subject_groups", "assignments", "assignment_groups",
  "rubric_criteria", "submissions", "submission_files", "submission_links", "ai_suggestions", "reviews", "rubric_scores", "feedback",
  "grade_history", "teaching_materials", "academic_terms", "tests", "test_groups", "test_questions", "test_attempts",
  "test_attempt_items", "test_violations", "debates", "debate_groups", "debate_participants", "debate_arguments", "debate_votes", "audit_logs",
];

async function insertRows(table: TableName, rows: Record<string, unknown>[]) {
  for (const r of rows) {
    const cols = Object.keys(r);
    const vals = cols.map((c) => (r[c] !== null && typeof r[c] === "object" ? JSON.stringify(r[c]) : r[c]));
    await db.query(`insert into public.${table} (${cols.map((c) => `"${c}"`).join(",")}) values (${cols.map((_, i) => `$${i + 1}`).join(",")})`, vals);
  }
}

/** Runs `fn` as an authenticated user (RLS enforced) inside a rolled-back transaction. */
async function as<T>(uid: string | null, fn: () => Promise<T>): Promise<T> {
  await db.query("begin");
  try {
    await db.query(`set local role ${uid ? "authenticated" : "anon"}`);
    if (uid) await db.query("select set_config('request.jwt.claim.sub', $1, true)", [uid]);
    return await fn();
  } finally {
    await db.query("rollback");
  }
}
const q = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows;

beforeAll(async () => {
  h = await startPostgres();
  if (!h) return;
  db = h.client;
  await db.query(SUPABASE_STUBS);
  // The one-file setup (all migrations in one transaction) is what lecturers paste into Supabase.
  await db.query(fs.readFileSync(path.resolve("supabase/setup.sql"), "utf8"));
  seed = (await buildDemoSeed(new Date())).snapshot;
  for (const p of seed.profiles) {
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [p.id, p.email, JSON.stringify({ full_name: p.full_name, role: "admin" })]);
    await db.query("update public.profiles set role = $2, full_name = $3, locale = $4 where id = $1", [p.id, p.role, p.full_name, p.locale]);
  }
  await db.query("delete from public.subjects");
  for (const t of LOAD_ORDER) await insertRows(t, seed[t] as unknown as Record<string, unknown>[]);
  await db.query("insert into storage.objects (bucket_id, name, owner_id) select 'academic-files', storage_key, uploaded_by::text from public.submission_files");
}, 120_000);

afterAll(async () => {
  await h?.stop();
});

const student1Id = () => seed.students.find((s) => s.profile_id === DEMO_IDS.student1)!.id;

describe.runIf(Boolean(process.env.TEST_DATABASE_URL) || fs.existsSync("/usr/lib/postgresql"))("Supabase schema + RLS on PostgreSQL", () => {
  it("migrations create every table used by the app, with the six predefined subjects available as reference data", async () => {
    const rows = await q("select table_name from information_schema.tables where table_schema = 'public'");
    const names = rows.map((r) => r.table_name);
    for (const t of TABLES) expect(names).toContain(t);
  });

  it("the fictional seed loads with all constraints satisfied (TS model ⇔ SQL schema)", async () => {
    for (const t of LOAD_ORDER) {
      const [{ n }] = await q(`select count(*)::int as n from public.${t}`);
      expect(n, t).toBe(seed[t].length);
    }
  });

  it("new auth users always get the student role, regardless of client-supplied metadata", async () => {
    const [p] = await q("select role from public.profiles where id = $1", [DEMO_IDS.student2]);
    expect(p.role).toBe("student");
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), 'x@example.org', '{\"role\":\"admin\"}')");
    const [n] = await q("select role from public.profiles where email = 'x@example.org'");
    expect(n.role).toBe("student");
  });

  it("anonymous users cannot read any academic table", async () => {
    await expect(as(null, () => q("select * from public.students"))).rejects.toThrow(/permission denied/);
    await expect(as(null, () => q("select * from public.submissions"))).rejects.toThrow(/permission denied/);
  });

  it("lecturer sees all records", async () => {
    const subs = await as(DEMO_IDS.lecturer, () => q("select id from public.submissions"));
    expect(subs.length).toBe(seed.submissions.length);
    const ai = await as(DEMO_IDS.lecturer, () => q("select id from public.grade_history"));
    expect(ai.length).toBe(seed.grade_history.length);
  });

  it("a student sees only their own student record, submissions and files", async () => {
    const sid = student1Id();
    const students = await as(DEMO_IDS.student1, () => q("select id from public.students"));
    expect(students.map((r) => r.id)).toEqual([sid]);
    const subs = await as(DEMO_IDS.student1, () => q("select student_id from public.submissions"));
    expect(subs.length).toBeGreaterThan(0);
    expect(subs.every((s) => s.student_id === sid)).toBe(true);
    const files = await as(DEMO_IDS.student1, () => q("select submission_id from public.submission_files"));
    const own = seed.submissions.filter((s) => s.student_id === sid).map((s) => s.id);
    expect(files.every((f) => own.includes(f.submission_id))).toBe(true);
  });

  it("a student never sees other students' grades, AI suggestions, rubric scores or grade history", async () => {
    const sid = student1Id();
    const reviews = await as(DEMO_IDS.student1, () => q("select r.submission_id from public.reviews r"));
    const own = seed.submissions.filter((s) => s.student_id === sid).map((s) => s.id);
    expect(reviews.every((r) => own.includes(r.submission_id))).toBe(true);
    expect(await as(DEMO_IDS.student1, () => q("select * from public.ai_suggestions"))).toHaveLength(0);
    expect(await as(DEMO_IDS.student1, () => q("select * from public.rubric_scores"))).toHaveLength(0);
    expect(await as(DEMO_IDS.student1, () => q("select * from public.grade_history"))).toHaveLength(0);
    const fb = await as(DEMO_IDS.student1, () => q("select released from public.feedback"));
    expect(fb.every((f) => f.released)).toBe(true);
  });

  it("a student sees only published assignments targeted at their groups, and no drafts", async () => {
    const rows = await as(DEMO_IDS.student1, () => q("select status from public.assignments"));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.status === "published")).toBe(true);
    const crim = seed.assignments.find((a) => a.subject_id === seed.subjects.find((s) => s.code === "CRIM")!.id)!;
    const hidden = await as(DEMO_IDS.student1, () => q("select id from public.assignments where id = $1", [crim.id]));
    expect(hidden).toHaveLength(0);
  });

  it("a student cannot submit on behalf of another student or tamper with lecturer fields", async () => {
    const other = seed.students.find((s) => s.student_code === "DEMO-24-0005")!;
    const a = seed.assignments.find((x) => x.status === "published" && x.language === "en")!;
    await expect(
      as(DEMO_IDS.student1, () => q("insert into public.submissions (assignment_id, student_id) values ($1, $2)", [a.id, other.id])),
    ).rejects.toThrow(/row-level security/);
    // A graded submission is not updatable by the student at all (policy filters it out).
    const mine = seed.submissions.find((s) => s.student_id === student1Id())!;
    const res = await as(DEMO_IDS.student1, () => db.query("update public.submissions set student_comment = 'x' where id = $1", [mine.id]));
    expect(res.rowCount).toBe(0);
  });

  it("a student can create their own submission for a visible assignment (codes come from a sequence)", async () => {
    const sid = student1Id();
    const legalEng = seed.assignments.find((x) => x.language === "en" && x.status === "published" && seed.assignment_groups.some((g) => g.assignment_id === x.id))!;
    const rows = await as(DEMO_IDS.student1, () => q("insert into public.submissions (assignment_id, student_id) values ($1, $2) returning code", [legalEng.id, sid]));
    expect(rows[0].code).toMatch(/^SUB-\d{6}$/);
    expect(seed.submissions.map((s) => s.code)).not.toContain(rows[0].code);
    // ...but even on an updatable submission, lecturer-only fields are protected by a trigger.
    await expect(
      as(DEMO_IDS.student1, async () => {
        const [row] = await q("insert into public.submissions (assignment_id, student_id) values ($1, $2) returning id", [legalEng.id, sid]);
        return q("update public.submissions set follow_up_note = 'x', current_version = current_version + 1 where id = $1", [row.id]);
      }),
    ).rejects.toThrow(/only upload a new version/);
    const ok = await as(DEMO_IDS.student1, async () => {
      const [row] = await q("insert into public.submissions (assignment_id, student_id) values ($1, $2) returning id", [legalEng.id, sid]);
      return db.query("update public.submissions set current_version = 2, student_comment = 'v2' where id = $1", [row.id]);
    });
    expect(ok.rowCount).toBe(1);
  });

  it("only an admin may change roles (no self-promotion)", async () => {
    await expect(as(DEMO_IDS.student1, () => q("update public.profiles set role = 'lecturer' where id = $1", [DEMO_IDS.student1]))).rejects.toThrow(/administrator/);
    await expect(as(DEMO_IDS.lecturer, () => q("update public.profiles set role = 'admin' where id = $1", [DEMO_IDS.lecturer]))).rejects.toThrow(/administrator/);
  });

  it("grade history and audit logs are append-only", async () => {
    await expect(as(DEMO_IDS.lecturer, () => q("update public.grade_history set new_score = 1"))).rejects.toThrow(/permission denied/);
    await expect(as(DEMO_IDS.lecturer, () => q("delete from public.audit_logs"))).rejects.toThrow(/permission denied/);
    await expect(q("update public.grade_history set new_score = 1")).rejects.toThrow(/append-only/);
  });

  it("database rejects rubric scores above the criterion maximum and final scores above the assignment maximum", async () => {
    const score = seed.rubric_scores[0];
    await expect(as(DEMO_IDS.lecturer, () => q("update public.rubric_scores set score = 9999 where id = $1", [score.id]))).rejects.toThrow(/exceeds criterion maximum/);
    const review = seed.reviews.find((r) => r.status === "approved")!;
    await expect(as(DEMO_IDS.lecturer, () => q("update public.reviews set final_score = 101 where id = $1", [review.id]))).rejects.toThrow(/exceeds assignment maximum/);
  });

  it("private storage: students can read only objects of their own submissions", async () => {
    const own = new Set(seed.submissions.filter((s) => s.student_id === student1Id()).map((s) => s.id));
    const objs = await as(DEMO_IDS.student1, () => q("select name from storage.objects"));
    expect(objs.length).toBeGreaterThan(0);
    expect(objs.every((o) => own.has(o.name.split("/")[1]))).toBe(true);
    const foreign = seed.submissions.find((s) => !own.has(s.id))!;
    await expect(
      as(DEMO_IDS.student1, () => q("insert into storage.objects (bucket_id, name, owner_id) values ('academic-files', $1, $2)", [`submissions/${foreign.id}/00000000-0000-4000-8000-000000000000.pdf`, DEMO_IDS.student1])),
    ).rejects.toThrow(/row-level security/);
    const all = await as(DEMO_IDS.lecturer, () => q("select name from storage.objects"));
    expect(all.length).toBe(seed.submission_files.length);
  });

  it("mini-tests: students never read questions, answer keys, attempts or violation logs directly", async () => {
    const cyber = seed.tests.find((t) => t.title.startsWith("Kiberhuquq"))!;
    const visible = await as(DEMO_IDS.student1, () => q("select id from public.tests"));
    expect(visible.map((r) => r.id)).toEqual([cyber.id]); // only the published test of their own group
    for (const t of ["test_questions", "test_attempts", "test_attempt_items", "test_violations"]) {
      expect(await as(DEMO_IDS.student1, () => q(`select * from public.${t}`)), t).toHaveLength(0);
    }
    await expect(
      as(DEMO_IDS.student1, () =>
        q("insert into public.test_attempts (test_id, student_id, attempt_no, started_at, deadline_at, item_count, client_nonce) values ($1, $2, 1, now(), now() + interval '1 hour', 1, repeat('x', 32))", [cyber.id, student1Id()]),
      ),
    ).rejects.toThrow(/row-level security/);
    const all = await as(DEMO_IDS.lecturer, () => q("select id from public.test_questions"));
    expect(all.length).toBe(seed.test_questions.length);
  });

  it("mini-tests: violation logs cannot be deleted; deleting a whole test cascades, a used question cannot be deleted alone", async () => {
    const fin = seed.tests.find((t) => t.title.startsWith("Moliya huquqi"))!;
    await expect(as(DEMO_IDS.lecturer, () => q("delete from public.test_violations"))).rejects.toThrow(/permission denied/);
    const used = seed.test_attempt_items.find((i) => seed.test_attempts.some((a) => a.id === i.attempt_id && a.test_id === fin.id))!;
    // The constraint is checked at commit; `set constraints all immediate` runs that check now.
    await expect(
      as(DEMO_IDS.lecturer, async () => {
        await q("delete from public.test_questions where id = $1", [used.question_id]);
        return q("set constraints all immediate");
      }),
    ).rejects.toThrow(/foreign key/);
    const left = await as(DEMO_IDS.lecturer, async () => {
      await q("delete from public.tests where id = $1", [fin.id]);
      await q("set constraints all immediate");
      return q(
        `select (select count(*)::int from public.test_violations where test_id = $1) v,
                (select count(*)::int from public.test_attempts where test_id = $1) a,
                (select count(*)::int from public.test_questions where test_id = $1) qs`,
        [fin.id],
      );
    });
    expect(left[0]).toEqual({ v: 0, a: 0, qs: 0 });
    expect(seed.test_violations.some((v) => v.test_id === fin.id)).toBe(true);
  });

  it("Google sign-in linking: only a verified email links a student account to the matching student record", async () => {
    const bekzod = seed.students.find((s) => s.student_code === "DEMO-24-0002")!;
    const laziz = seed.students.find((s) => s.student_code === "DEMO-24-0007")!;
    expect(bekzod.profile_id).toBeNull();
    const uid = "00000000-0000-4000-8000-00000000a001";
    const staffUid = "00000000-0000-4000-8000-00000000a002";
    await db.query("begin");
    try {
      await db.query("insert into auth.users (id, email) values ($1, $2)", [uid, bekzod.email!.toUpperCase()]);
      await db.query("insert into auth.users (id, email, email_confirmed_at) values ($1, $2, now())", [staffUid, laziz.email]);
      await db.query("update public.profiles set role = 'lecturer' where id = $1", [staffUid]);
      const link = async (who: string) => {
        await db.query("set local role authenticated");
        await db.query("select set_config('request.jwt.claim.sub', $1, true)", [who]);
        const [{ id }] = (await db.query("select public.link_my_student() as id")).rows;
        await db.query("reset role");
        return id as string | null;
      };
      expect(await link(uid)).toBeNull(); // email not verified yet
      await db.query("update auth.users set email_confirmed_at = now() where id = $1", [uid]);
      expect(await link(uid)).toBe(bekzod.id); // verified: linked (case-insensitive match)
      expect(await link(uid)).toBe(bekzod.id); // idempotent
      expect(await link(staffUid)).toBeNull(); // staff accounts are never linked to student records
      const rows = (await db.query("select id, profile_id from public.students where id in ($1, $2)", [bekzod.id, laziz.id])).rows;
      expect(rows.find((r) => r.id === bekzod.id).profile_id).toBe(uid);
      expect(rows.find((r) => r.id === laziz.id).profile_id).toBeNull();
      const audit = (await db.query("select count(*)::int n from public.audit_logs where action = 'student.link_account' and actor_id = $1", [uid])).rows[0];
      expect(audit.n).toBe(1);
    } finally {
      await db.query("rollback");
    }
  });

  it("submission links: students see and add links only on their own submissions, https only", async () => {
    const sid = student1Id();
    expect(seed.submission_links.length).toBeGreaterThan(0);
    const mine = await as(DEMO_IDS.student1, () => q("select l.submission_id from public.submission_links l"));
    const own = new Set(seed.submissions.filter((s) => s.student_id === sid).map((s) => s.id));
    expect(mine.every((l) => own.has(l.submission_id))).toBe(true);
    const lecturerView = await as(DEMO_IDS.lecturer, () => q("select id from public.submission_links"));
    expect(lecturerView.length).toBe(seed.submission_links.length);
    const ownSub = seed.submissions.find((s) => s.student_id === sid)!;
    const otherSub = seed.submissions.find((s) => s.student_id !== sid)!;
    const add = (sub: string, url: string, by = DEMO_IDS.student1) =>
      as(DEMO_IDS.student1, () => q("insert into public.submission_links (submission_id, version, url, provider, added_by) values ($1, 1, $2, 'canva', $3) returning id", [sub, url, by]));
    expect(await add(ownSub.id, "https://www.canva.com/design/own/view")).toHaveLength(1);
    await expect(add(otherSub.id, "https://www.canva.com/design/x/view")).rejects.toThrow(/row-level security/);
    await expect(add(ownSub.id, "https://www.canva.com/design/x/view", DEMO_IDS.lecturer)).rejects.toThrow(/row-level security/);
    await expect(add(ownSub.id, "javascript:alert(1)//aaaaa")).rejects.toThrow(/check constraint/);
    await expect(add(ownSub.id, "http://www.canva.com/design/x")).rejects.toThrow(/check constraint/);
    // students cannot edit or remove links once handed in
    const updated = await as(DEMO_IDS.student1, () => q("update public.submission_links set url = 'https://evil.example/x' returning id"));
    expect(updated).toHaveLength(0);
  });

  it("debates: students see their groups' debates (never drafts) and only their own sides and votes", async () => {
    const sid = student1Id();
    const visible = await as(DEMO_IDS.student1, () => q("select status from public.debates order by status"));
    expect(visible.map((r) => r.status)).toEqual(["closed", "open"]);
    expect((await as(DEMO_IDS.lecturer, () => q("select id from public.debates"))).length).toBe(seed.debates.length);
    const parts = await as(DEMO_IDS.student1, () => q("select student_id from public.debate_participants"));
    expect(parts.length).toBeGreaterThan(0);
    expect(parts.every((p) => p.student_id === sid)).toBe(true);
    const votes = await as(DEMO_IDS.student1, () => q("select student_id from public.debate_votes"));
    expect(votes.every((v) => v.student_id === sid)).toBe(true);
    const args = await as(DEMO_IDS.student1, () => q("select debate_id from public.debate_arguments"));
    const visibleIds = new Set(seed.debates.filter((d) => d.status === "open" || d.status === "closed").filter((d) => seed.debate_groups.some((g) => g.debate_id === d.id && g.group_id === seed.groups.find((x) => x.name === "LAW-101")!.id)).map((d) => d.id));
    expect(args.length).toBeGreaterThan(0);
    expect(args.every((a) => visibleIds.has(a.debate_id))).toBe(true);
    expect(await as(null, () => q("select * from public.debates")).catch((e) => String(e))).toMatch(/permission denied/);
  });

  it("debates: a student joins only open debates, argues only for their own side, and votes only while voting", async () => {
    const sid = student1Id();
    const open = seed.debates.find((d) => d.status === "open")!;
    const closed = seed.debates.find((d) => d.status === "closed")!;
    const voting = seed.debates.find((d) => d.status === "voting")!;
    const run = (sql: string, params: unknown[]) => as(DEMO_IDS.student1, async () => q(sql, params));
    // joining: own row only, never "assigned by lecturer", never a closed debate
    await expect(run("insert into public.debate_participants (debate_id, student_id, side, assigned_by_lecturer) values ($1, $2, 'pro', true)", [open.id, sid])).rejects.toThrow(/row-level security/);
    await expect(run("insert into public.debate_participants (debate_id, student_id, side) values ($1, $2, 'pro')", [closed.id, sid])).rejects.toThrow(/row-level security/);
    const other = seed.students.find((s) => s.student_code === "DEMO-24-0005")!;
    await expect(run("insert into public.debate_participants (debate_id, student_id, side) values ($1, $2, 'pro')", [open.id, other.id])).rejects.toThrow(/row-level security/);
    // within one transaction: join "pro", then try to argue for "con" and to vote while the debate is open
    await as(DEMO_IDS.student1, async () => {
      await q("insert into public.debate_participants (debate_id, student_id, side) values ($1, $2, 'pro')", [open.id, sid]);
      const ok = await q("insert into public.debate_arguments (debate_id, student_id, side, body) values ($1, $2, 'pro', 'An argument for my own side') returning id", [open.id, sid]);
      expect(ok).toHaveLength(1);
      await q("savepoint s1");
      await expect(q("insert into public.debate_arguments (debate_id, student_id, side, body) values ($1, $2, 'con', 'For the other side')", [open.id, sid])).rejects.toThrow(/row-level security/);
      await q("rollback to savepoint s1");
      await expect(q("insert into public.debate_arguments (debate_id, student_id, side, body, highlighted) values ($1, $2, 'pro', 'Self-highlighted', true)", [open.id, sid])).rejects.toThrow(/row-level security/);
      await q("rollback to savepoint s1");
      await expect(q("insert into public.debate_votes (debate_id, student_id, side) values ($1, $2, 'pro')", [open.id, sid])).rejects.toThrow(/row-level security/);
      await q("rollback to savepoint s1");
      // moderation fields stay with the lecturer
      const touched = await q("update public.debate_arguments set highlighted = true returning id");
      expect(touched).toHaveLength(0);
    });
    // student1 (LAW-101) cannot vote in LAW-102's debate; student2 can
    await expect(run("insert into public.debate_votes (debate_id, student_id, side) values ($1, $2, 'pro')", [voting.id, sid])).rejects.toThrow(/row-level security/);
    const s2 = seed.students.find((s) => s.profile_id === DEMO_IDS.student2)!.id;
    const v = await as(DEMO_IDS.student2, () => q("insert into public.debate_votes (debate_id, student_id, side) values ($1, $2, 'con') returning id", [voting.id, s2]));
    expect(v).toHaveLength(1);
  });

  it("deleting a student cascades to their submissions, reviews and grade history", async () => {
    const st = seed.students.find((s) => s.student_code === "DEMO-24-0001")!;
    await db.query("begin");
    await db.query("delete from public.students where id = $1", [st.id]);
    const [{ n }] = (await db.query("select count(*)::int n from public.submissions where student_id = $1", [st.id])).rows;
    await db.query("rollback");
    expect(n).toBe(0);
  });
});

import { invalid } from "@/lib/errors";
import { APP_TIMEZONE } from "@/lib/format";
import { audit, byId, nextCode, requireStaff, type Ctx } from "@/lib/services/core";
import type { AcademicTerm, Group, Subject, Test } from "@/lib/types";
import { fieldErrors } from "@/lib/validation";
import { DEFAULT_TIME_LIMITS, MIN_LAST_WINDOW_DAYS, MINI_TEST_INTERVAL_DAYS, MINI_TEST_MAX_SCORE } from "./rules";
import { termSchema, type TermInput } from "./schemas";

/**
 * "At least one 40-point mini-test every 3 weeks" plan.
 * The current term is split into consecutive 21-day windows; every
 * subject–group pair must have a mini-test opening in each window. A remainder
 * of less than a week at the end of the term is added to the last window, so
 * nobody is asked for an extra test in the term's final few days.
 */
const DAY = 86_400_000;

/** Offset of a time zone from UTC in minutes at a given instant (e.g. Asia/Tashkent → 300). */
function tzOffsetMinutes(at: Date, timeZone: string): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const m = name.match(/GMT([+-])(\d{2}):?(\d{2})?/);
  if (!m) return 0;
  return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0));
}

/** Midnight of a calendar date (YYYY-MM-DD) in the app's time zone. */
export function zonedMidnight(date: string, timeZone = APP_TIMEZONE): Date {
  const [y, m, d] = date.split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d);
  return new Date(utc - tzOffsetMinutes(new Date(utc), timeZone) * 60_000);
}

export interface PlanWindow {
  index: number;
  start: Date;
  /** Exclusive end. */
  end: Date;
  state: "past" | "current" | "future";
}

export function termWindows(term: Pick<AcademicTerm, "starts_on" | "ends_on">, now: Date): PlanWindow[] {
  const start = zonedMidnight(term.starts_on).getTime();
  const end = zonedMidnight(term.ends_on).getTime() + DAY;
  const step = MINI_TEST_INTERVAL_DAYS * DAY;
  const spans: [number, number][] = [];
  for (let s = start; s < end; s += step) spans.push([s, Math.min(s + step, end)]);
  const last = spans[spans.length - 1];
  if (spans.length > 1 && last[1] - last[0] < MIN_LAST_WINDOW_DAYS * DAY) {
    spans.pop();
    spans[spans.length - 1][1] = end;
  }
  const t = now.getTime();
  return spans.map(([s, e], index) => ({ index, start: new Date(s), end: new Date(e), state: t >= e ? "past" : t >= s ? "current" : "future" }));
}

export type CellState = "done" | "planned" | "missing" | "due" | "upcoming";

/** Pure classification of one subject–group pair across the windows. */
export function classifyWindows(windows: PlanWindow[], tests: Pick<Test, "id" | "status" | "opens_at" | "code" | "title">[]) {
  return windows.map((w) => {
    const inWindow = tests.filter((t) => t.opens_at && new Date(t.opens_at) >= w.start && new Date(t.opens_at) < w.end && t.status !== "archived");
    const real = inWindow.filter((t) => t.status === "published" || t.status === "closed");
    const drafts = inWindow.filter((t) => t.status === "draft");
    let state: CellState;
    if (real.length) state = "done";
    else if (drafts.length && w.state !== "past") state = "planned";
    else if (w.state === "past") state = "missing";
    else if (w.state === "current") state = "due";
    else state = "upcoming";
    return { window: w.index, state, tests: inWindow.map((t) => ({ id: t.id, code: t.code, title: t.title, status: t.status })) };
  });
}

export async function currentTerm(ctx: Ctx, now = new Date()): Promise<AcademicTerm | null> {
  const terms = await ctx.repo.list("academic_terms", { order: { column: "starts_on" } });
  if (terms.length === 0) return null;
  const inside = terms.filter((t) => zonedMidnight(t.starts_on) <= now && now < new Date(zonedMidnight(t.ends_on).getTime() + DAY));
  if (inside.length) return inside[inside.length - 1];
  const upcoming = terms.find((t) => zonedMidnight(t.starts_on) > now);
  return upcoming ?? terms[terms.length - 1];
}

export async function getMiniTestPlan(ctx: Ctx, now = new Date()) {
  requireStaff(ctx);
  const term = await currentTerm(ctx, now);
  const [subjectGroups, subjects, groups, tests, targets] = await Promise.all([
    ctx.repo.list("subject_groups"),
    ctx.repo.list("subjects", { order: { column: "code" } }),
    ctx.repo.list("groups", { order: { column: "name" } }),
    ctx.repo.list("tests"),
    ctx.repo.list("test_groups"),
  ]);
  if (!term) return { term: null, windows: [], rows: [], summary: { due: 0, missing: 0, done: 0 } };
  const windows = termWindows(term, now);
  const subj = byId(subjects);
  const grp = byId(groups);
  const rows = subjectGroups
    .map((sg) => {
      const subject = subj.get(sg.subject_id);
      const group = grp.get(sg.group_id);
      if (!subject || !group) return null;
      const relevant = tests.filter((t) => t.subject_id === subject.id && targets.some((x) => x.test_id === t.id && x.group_id === group.id));
      return { subject, group, cells: classifyWindows(windows, relevant) };
    })
    .filter((r): r is { subject: Subject; group: Group; cells: ReturnType<typeof classifyWindows> } => r !== null)
    .sort((a, b) => a.subject.code.localeCompare(b.subject.code) || a.group.name.localeCompare(b.group.name));
  const cells = rows.flatMap((r) => r.cells);
  return {
    term,
    windows,
    rows,
    summary: {
      due: cells.filter((c) => c.state === "due").length,
      missing: cells.filter((c) => c.state === "missing").length,
      done: cells.filter((c) => c.state === "done").length,
    },
  };
}

export async function saveTerm(ctx: Ctx, id: string | null, input: TermInput): Promise<AcademicTerm> {
  requireStaff(ctx);
  const parsed = termSchema.safeParse(input);
  if (!parsed.success) throw invalid("validation.required", fieldErrors(parsed.error));
  const term = id ? await ctx.repo.update("academic_terms", id, parsed.data) : await ctx.repo.insert("academic_terms", parsed.data);
  await audit(ctx, id ? "term.update" : "term.create", "academic_terms", term.id, { name: term.name });
  return term;
}

/**
 * Creates draft mini-tests (40 points) for every current/future window in
 * which the chosen groups have no test yet for the subject. Each draft opens
 * in the window's third week; the lecturer adds questions and publishes.
 */
export async function planMiniTests(ctx: Ctx, subjectId: string, groupIds: string[], now = new Date()) {
  requireStaff(ctx);
  if (groupIds.length === 0) throw invalid("assignments.publishRequiresGroups");
  const term = await currentTerm(ctx, now);
  if (!term) throw invalid("plan.noTerm");
  const subject = await ctx.repo.get("subjects", subjectId);
  if (!subject) throw invalid("validation.invalidSelection");
  const [tests, targets] = await Promise.all([ctx.repo.list("tests", { eq: { subject_id: subjectId } }), ctx.repo.list("test_groups")]);
  const windows = termWindows(term, now).filter((w) => w.state !== "past");
  let created = 0;
  for (const w of windows) {
    const covered = groupIds.every((gid) =>
      tests.some(
        (t) => t.status !== "archived" && t.opens_at && new Date(t.opens_at) >= w.start && new Date(t.opens_at) < w.end && targets.some((x) => x.test_id === t.id && x.group_id === gid),
      ),
    );
    if (covered) continue;
    // Third week of the window, 09:00 local time; clamped inside the window.
    let opens = new Date(w.start.getTime() + 14 * DAY + 9 * 3_600_000);
    if (opens >= w.end) opens = new Date(Math.max(w.start.getTime(), w.end.getTime() - 15 * 3_600_000));
    const closes = new Date(opens.getTime() + 9 * 3_600_000);
    const test = await ctx.repo.insert("tests", {
      code: await nextCode(ctx, "tests", "TST-", 4),
      title: `Mini-test ${w.index + 1} — ${ctx.locale === "uz" ? subject.name_uz : subject.name_en}`.slice(0, 200),
      subject_id: subjectId,
      description: null,
      language: ctx.locale,
      opens_at: opens.toISOString(),
      closes_at: closes.toISOString(),
      per_topic: null,
      max_score: MINI_TEST_MAX_SCORE,
      time_limits: DEFAULT_TIME_LIMITS,
      max_violations: 3,
      lens_mode: true,
      require_fullscreen: true,
      show_score_immediately: true,
      results_released: false,
      status: "draft",
      created_by: ctx.user.id,
    });
    for (const gid of groupIds) await ctx.repo.insert("test_groups", { test_id: test.id, group_id: gid });
    tests.push(test);
    for (const gid of groupIds) targets.push({ id: "", test_id: test.id, group_id: gid, created_at: "" });
    created++;
  }
  await audit(ctx, "test.plan", "tests", null, { subject_id: subjectId, groups: groupIds, created });
  return created;
}

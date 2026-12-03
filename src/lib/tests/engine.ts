import { createHash, randomBytes, randomInt } from "node:crypto";
import type { Repo } from "@/lib/db/repo";
import { AppError, invalid, notFound } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import { byId, type Ctx } from "@/lib/services/core";
import type {
  AttemptStatus,
  QuestionType,
  Test,
  TestAttempt,
  TestAttemptItem,
  TestQuestion,
  ViolationKind,
} from "@/lib/types";
import { VIOLATION_KINDS } from "@/lib/types";
import { ANSWER_GRACE_MS, gradeFromPercent, isChoice, round2 } from "./rules";

/**
 * Server-side mini-test engine.
 *
 * Integrity guarantees enforced here (not in the browser):
 *  - each student gets a random selection per topic, in random order, with shuffled options;
 *  - questions are released ONE AT A TIME; the browser never holds upcoming questions
 *    or any answer key;
 *  - every question has its own server-measured time limit; late answers do not count;
 *  - navigation is forward-only (earlier answers cannot be changed);
 *  - an attempt is bound to a random token held only by the tab that started it;
 *  - a violation cancels the attempt (restart with new questions); after the allowed
 *    number of violations the student is locked out until the lecturer unlocks them;
 *  - one completed attempt per student unless the lecturer allows a retake.
 *
 * `sys` is a privileged repository (service role in production): students never read
 * test tables directly; this engine reads and writes them after authorizing the student.
 */
export interface EngineDeps {
  sys: Repo;
  now?: () => Date;
  /** Random integer in [0, maxExclusive). Defaults to crypto.randomInt; the demo seed passes a seeded generator. */
  random?: (maxExclusive: number) => number;
}

export interface QuestionView {
  attemptId: string;
  position: number;
  total: number;
  type: QuestionType;
  topic: string;
  caseText: string | null;
  prompt: string;
  /** Option texts in this student's display order. Answers are sent back as display indexes. */
  options: string[];
  multiple: boolean;
  points: number;
  secondsLeft: number;
  attemptSecondsLeft: number;
}

export interface ResultView {
  attemptId: string;
  status: AttemptStatus;
  score: number | null;
  maxScore: number;
  percent: number | null;
  grade: 2 | 3 | 4 | 5 | null;
  rawScore: number | null;
  rawTotal: number | null;
  correctCount: number;
  itemCount: number;
  needsManual: boolean;
  durationSeconds: number | null;
  finishedAt: string | null;
  topics: { topic: string; earned: number; total: number }[];
  /** Per-question outcome; only once the lecturer releases results. Never includes answer keys. */
  items: { position: number; topic: string; type: QuestionType; prompt: string; points: number | null; maxPoints: number; answered: boolean; comment: string | null }[] | null;
}

export interface TestOverview {
  test: {
    id: string;
    code: string;
    title: string;
    description: string | null;
    language: Test["language"];
    subjectName: { uz: string; en: string } | null;
    opensAt: string | null;
    closesAt: string | null;
    maxScore: number;
    maxViolations: number;
    lensMode: boolean;
    requireFullscreen: boolean;
    timeLimits: Test["time_limits"];
    questionCount: number;
    topics: string[];
    estimatedSeconds: number;
  };
  student: { name: string; code: string; groups: string[] };
  windowState: "upcoming" | "open" | "closed";
  violations: number;
  locked: boolean;
  lastViolation: { kind: ViolationKind; at: string } | null;
  /** True when opening the page cancelled an unfinished attempt (reload / second window / closed tab). */
  abandoned: boolean;
  result: ResultView | null;
  scoreHidden: boolean;
  canStart: boolean;
}

export interface ViolationOutcome {
  violations: number;
  maxViolations: number;
  locked: boolean;
}

export type StepResult =
  | { kind: "question"; question: QuestionView }
  | { kind: "finished"; status: AttemptStatus; result: ResultView | null; scoreHidden: boolean };

const nowOf = (d: EngineDeps) => (d.now ? d.now() : new Date());
const iso = (d: Date) => d.toISOString();
const ms = (s: string) => new Date(s).getTime();

function shuffle<T>(arr: T[], rnd: (maxExclusive: number) => number = randomInt): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function sameSet(a: number[] | null, b: number[]): boolean {
  if (!a || a.length !== b.length) return false;
  const s = new Set(a);
  return b.every((x) => s.has(x));
}

async function sysAudit(d: EngineDeps, actor: string, action: string, entityId: string | null, details: Record<string, unknown>) {
  await d.sys.insert("audit_logs", { actor_id: actor, action, entity: "tests", entity_id: entityId, details });
}

// ---------------------------------------------------------------------------
// Loading and authorization
// ---------------------------------------------------------------------------

function requireStudentId(ctx: Ctx): string {
  if (ctx.user.role !== "student" || !ctx.user.student_id) throw new AppError("forbidden", "errors.forbidden");
  return ctx.user.student_id;
}

async function studentGroups(d: EngineDeps, studentId: string) {
  return (await d.sys.list("group_memberships", { eq: { student_id: studentId } })).map((m) => m.group_id);
}

/** A student may see a test only when it is published/closed and targets one of their groups. */
async function visibleTest(d: EngineDeps, studentId: string, testId: string): Promise<Test> {
  const test = await d.sys.get("tests", testId);
  if (!test || (test.status !== "published" && test.status !== "closed")) throw notFound();
  const [groups, targets] = await Promise.all([studentGroups(d, studentId), d.sys.list("test_groups", { eq: { test_id: testId } })]);
  if (!targets.some((t) => groups.includes(t.group_id))) throw notFound();
  return test;
}

async function attemptsOf(d: EngineDeps, testId: string, studentId: string) {
  return d.sys.list("test_attempts", { eq: { test_id: testId, student_id: studentId }, order: { column: "attempt_no" } });
}

async function violationCount(d: EngineDeps, testId: string, studentId: string) {
  const v = await d.sys.list("test_violations", { eq: { test_id: testId, student_id: studentId, forgiven: false } });
  return { count: v.length, last: v.sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null };
}

function windowState(test: Test, now: Date): TestOverview["windowState"] {
  if (test.status === "closed") return "closed";
  if (test.opens_at && now.getTime() < ms(test.opens_at)) return "upcoming";
  if (test.closes_at && now.getTime() >= ms(test.closes_at)) return "closed";
  return "open";
}

/** Loads an attempt for its owner, checking the per-tab token. */
async function ownedAttempt(ctx: Ctx, d: EngineDeps, attemptId: string, nonce: string): Promise<{ attempt: TestAttempt; test: Test; studentId: string }> {
  const studentId = requireStudentId(ctx);
  const attempt = await d.sys.get("test_attempts", attemptId);
  if (!attempt || attempt.student_id !== studentId) throw notFound();
  if (attempt.status === "in_progress" && attempt.client_nonce !== nonce) {
    // Another tab/device holds this attempt (or it was restarted elsewhere).
    throw new AppError("conflict", "tests.sessionMismatch");
  }
  const test = await d.sys.get("tests", attempt.test_id);
  if (!test) throw notFound();
  return { attempt, test, studentId };
}

// ---------------------------------------------------------------------------
// Grading
// ---------------------------------------------------------------------------

/** Grades a finished attempt: all-or-nothing for choice questions; written kazus answers wait for the lecturer. */
export async function gradeAttempt(sys: Repo, attempt: TestAttempt, test: Test): Promise<TestAttempt> {
  const items = await sys.list("test_attempt_items", { eq: { attempt_id: attempt.id }, order: { column: "position" } });
  const questions = byId(await sys.list("test_questions", { eq: { test_id: test.id } }));
  let raw = 0;
  let total = 0;
  let needsManual = false;
  for (const item of items) {
    const q = questions.get(item.question_id);
    let auto: number | null;
    if (!q) auto = 0;
    else if (isChoice(q.type)) auto = sameSet(item.response, q.correct) ? item.max_points : 0;
    else auto = item.response_text && item.response_text.trim() ? null : 0;
    if (auto !== item.auto_points) await sys.update("test_attempt_items", item.id, { auto_points: auto });
    if (auto === null && item.manual_points === null) needsManual = true;
    raw += item.manual_points ?? auto ?? 0;
    total += item.max_points;
  }
  return sys.update("test_attempts", attempt.id, {
    raw_score: round2(raw),
    raw_total: round2(total),
    score: total > 0 ? round2((raw / total) * test.max_score) : 0,
    needs_manual: needsManual,
  });
}

async function finalize(d: EngineDeps, attempt: TestAttempt, test: Test, status: "submitted" | "timed_out", now: Date): Promise<TestAttempt> {
  const updated = await d.sys.update("test_attempts", attempt.id, { status, finished_at: iso(now) });
  return gradeAttempt(d.sys, updated, test);
}

export async function buildResultView(sys: Repo, attempt: TestAttempt, test: Test, withItems: boolean): Promise<ResultView> {
  const items = await sys.list("test_attempt_items", { eq: { attempt_id: attempt.id }, order: { column: "position" } });
  const questions = byId(await sys.list("test_questions", { eq: { test_id: test.id } }));
  const topics = new Map<string, { earned: number; total: number }>();
  let correct = 0;
  for (const it of items) {
    const q = questions.get(it.question_id);
    const topic = q?.topic ?? "—";
    const earned = it.manual_points ?? it.auto_points ?? 0;
    if (it.auto_points !== null && it.auto_points === it.max_points) correct++;
    const t = topics.get(topic) ?? { earned: 0, total: 0 };
    t.earned += earned;
    t.total += it.max_points;
    topics.set(topic, t);
  }
  const percent = attempt.raw_total ? round2(((attempt.raw_score ?? 0) / attempt.raw_total) * 100) : null;
  return {
    attemptId: attempt.id,
    status: attempt.status,
    score: attempt.score,
    maxScore: test.max_score,
    percent,
    grade: gradeFromPercent(percent),
    rawScore: attempt.raw_score,
    rawTotal: attempt.raw_total,
    correctCount: correct,
    itemCount: items.length,
    needsManual: attempt.needs_manual,
    durationSeconds: attempt.finished_at ? Math.round((ms(attempt.finished_at) - ms(attempt.started_at)) / 1000) : null,
    finishedAt: attempt.finished_at,
    topics: [...topics.entries()].map(([topic, v]) => ({ topic, earned: round2(v.earned), total: round2(v.total) })),
    items: withItems
      ? items.map((it) => {
          const q = questions.get(it.question_id);
          return {
            position: it.position,
            topic: q?.topic ?? "—",
            type: q?.type ?? "single",
            prompt: q?.prompt ?? "",
            points: it.manual_points ?? it.auto_points,
            maxPoints: it.max_points,
            answered: Boolean((it.response && it.response.length) || (it.response_text && it.response_text.trim())),
            comment: it.grader_comment,
          };
        })
      : null,
  };
}

// ---------------------------------------------------------------------------
// Question delivery
// ---------------------------------------------------------------------------

async function itemAt(d: EngineDeps, attemptId: string, position: number): Promise<TestAttemptItem | null> {
  return (await d.sys.list("test_attempt_items", { eq: { attempt_id: attemptId, position }, limit: 1 }))[0] ?? null;
}

/**
 * Returns the current question (opening it and starting its clock on first delivery),
 * skipping questions whose time has run out, or finishes the attempt.
 */
async function step(d: EngineDeps, attempt: TestAttempt, test: Test, now: Date): Promise<StepResult> {
  let current = attempt;
  for (;;) {
    if (current.current_index >= current.item_count) {
      const done = await finalize(d, current, test, "submitted", now);
      return finished(d, done, test);
    }
    if (now.getTime() > ms(current.deadline_at) + ANSWER_GRACE_MS) {
      const done = await finalize(d, current, test, "timed_out", now);
      return finished(d, done, test);
    }
    let item = await itemAt(d, current.id, current.current_index);
    if (!item) throw notFound();
    if (!item.opened_at) {
      const deadline = Math.min(now.getTime() + item.seconds * 1000, ms(current.deadline_at));
      item = await d.sys.update("test_attempt_items", item.id, { opened_at: iso(now), deadline_at: iso(new Date(deadline)) });
    }
    if (now.getTime() > ms(item.deadline_at!) + ANSWER_GRACE_MS) {
      // Time for this question is over: it stays unanswered and the next one opens.
      if (!item.answered_at) await d.sys.update("test_attempt_items", item.id, { answered_at: iso(now) });
      current = await d.sys.update("test_attempts", current.id, { current_index: current.current_index + 1 });
      continue;
    }
    const q = await d.sys.get("test_questions", item.question_id);
    if (!q) throw notFound();
    return {
      kind: "question",
      question: {
        attemptId: current.id,
        position: item.position,
        total: current.item_count,
        type: q.type,
        topic: q.topic,
        caseText: q.case_text,
        prompt: q.prompt,
        options: item.option_order.map((i) => q.options[i]),
        multiple: q.type === "multiple",
        points: item.max_points,
        secondsLeft: Math.max(0, Math.ceil((ms(item.deadline_at!) - now.getTime()) / 1000)),
        attemptSecondsLeft: Math.max(0, Math.ceil((ms(current.deadline_at) - now.getTime()) / 1000)),
      },
    };
  }
}

async function finished(d: EngineDeps, attempt: TestAttempt, test: Test): Promise<StepResult> {
  // A cancelled attempt (violation, reload, second window) has no result: the student restarts.
  if (attempt.status === "cancelled" || attempt.status === "voided") return { kind: "finished", status: attempt.status, result: null, scoreHidden: false };
  const visible = test.show_score_immediately || test.results_released;
  return {
    kind: "finished",
    status: attempt.status,
    result: visible ? await buildResultView(d.sys, attempt, test, test.results_released) : null,
    scoreHidden: !visible,
  };
}

// ---------------------------------------------------------------------------
// Student API
// ---------------------------------------------------------------------------

export async function listTestsForStudent(ctx: Ctx, d: EngineDeps) {
  const studentId = requireStudentId(ctx);
  const now = nowOf(d);
  const groups = await studentGroups(d, studentId);
  if (groups.length === 0) return [];
  const targets = await d.sys.list("test_groups", { in: { column: "group_id", values: groups } });
  const ids = [...new Set(targets.map((t) => t.test_id))];
  if (ids.length === 0) return [];
  const [tests, subjects, attempts, violations] = await Promise.all([
    d.sys.list("tests", { in: { column: "id", values: ids } }),
    d.sys.list("subjects"),
    d.sys.list("test_attempts", { eq: { student_id: studentId } }),
    d.sys.list("test_violations", { eq: { student_id: studentId, forgiven: false } }),
  ]);
  const subj = byId(subjects);
  return tests
    .filter((t) => t.status === "published" || t.status === "closed")
    .map((t) => {
      const mine = attempts.filter((a) => a.test_id === t.id);
      const done = mine.filter((a) => a.status === "submitted" || a.status === "timed_out").sort((a, b) => b.attempt_no - a.attempt_no)[0] ?? null;
      const v = violations.filter((x) => x.test_id === t.id).length;
      const state: "completed" | "locked" | "upcoming" | "open" | "closed" = done
        ? "completed"
        : v >= t.max_violations
          ? "locked"
          : windowState(t, now);
      return {
        test: { id: t.id, code: t.code, title: t.title, opens_at: t.opens_at, closes_at: t.closes_at, max_score: t.max_score },
        subject: subj.get(t.subject_id) ?? null,
        state,
        score: done && (t.show_score_immediately || t.results_released) ? done.score : null,
        needsManual: done?.needs_manual ?? false,
      };
    })
    .sort((a, b) => String(a.test.opens_at ?? "").localeCompare(String(b.test.opens_at ?? "")));
}

/**
 * Opening the test page. An unfinished attempt found here means the page was
 * reloaded, closed or opened in another window: it is cancelled and counts as a
 * violation (expired attempts are just graded).
 */
export async function openTest(ctx: Ctx, d: EngineDeps, testId: string): Promise<TestOverview> {
  const studentId = requireStudentId(ctx);
  const now = nowOf(d);
  const test = await visibleTest(d, studentId, testId);
  let abandoned = false;
  for (const a of (await attemptsOf(d, testId, studentId)).filter((x) => x.status === "in_progress")) {
    if (now.getTime() > ms(a.deadline_at) + ANSWER_GRACE_MS) {
      await finalize(d, a, test, "timed_out", now);
    } else {
      await cancelWithViolation(ctx, d, a, test, studentId, "page_reload", null, now);
      abandoned = true;
    }
  }
  return overview(d, test, studentId, now, abandoned);
}

async function overview(d: EngineDeps, test: Test, studentId: string, now: Date, abandoned: boolean): Promise<TestOverview> {
  const [questions, student, subject, attempts, v, memberships, groups] = await Promise.all([
    d.sys.list("test_questions", { eq: { test_id: test.id } }),
    d.sys.get("students", studentId),
    d.sys.get("subjects", test.subject_id),
    attemptsOf(d, test.id, studentId),
    violationCount(d, test.id, studentId),
    d.sys.list("group_memberships", { eq: { student_id: studentId } }),
    d.sys.list("groups"),
  ]);
  const topics = [...new Set(questions.sort((a, b) => a.position - b.position).map((q) => q.topic))];
  let count = 0;
  let seconds = 0;
  for (const topic of topics) {
    const qs = questions.filter((q) => q.topic === topic);
    const take = test.per_topic ? Math.min(test.per_topic, qs.length) : qs.length;
    count += take;
    const avg = qs.reduce((s, q) => s + (q.seconds ?? test.time_limits[q.type]), 0) / Math.max(1, qs.length);
    seconds += take * avg;
  }
  const done = attempts.filter((a) => a.status === "submitted" || a.status === "timed_out").sort((a, b) => b.attempt_no - a.attempt_no)[0] ?? null;
  const visible = test.show_score_immediately || test.results_released;
  const locked = v.count >= test.max_violations;
  const ws = windowState(test, now);
  return {
    test: {
      id: test.id,
      code: test.code,
      title: test.title,
      description: test.description,
      language: test.language,
      subjectName: subject ? { uz: subject.name_uz, en: subject.name_en } : null,
      opensAt: test.opens_at,
      closesAt: test.closes_at,
      maxScore: test.max_score,
      maxViolations: test.max_violations,
      lensMode: test.lens_mode,
      requireFullscreen: test.require_fullscreen,
      timeLimits: test.time_limits,
      questionCount: count,
      topics,
      estimatedSeconds: Math.round(seconds),
    },
    student: {
      name: student?.full_name ?? "",
      code: student?.student_code ?? "",
      groups: memberships.map((m) => groups.find((g) => g.id === m.group_id)?.name).filter((x): x is string => Boolean(x)),
    },
    windowState: ws,
    violations: v.count,
    locked,
    lastViolation: v.last ? { kind: v.last.kind, at: v.last.created_at } : null,
    abandoned,
    result: done && visible ? await buildResultView(d.sys, done, test, test.results_released) : null,
    scoreHidden: Boolean(done) && !visible,
    canStart: !done && !locked && ws === "open" && test.status === "published" && count > 0,
  };
}

export async function startAttempt(
  ctx: Ctx,
  d: EngineDeps,
  testId: string,
  client: { agreed: boolean; ip?: string | null; userAgent?: string | null },
): Promise<{ attemptId: string; nonce: string; step: StepResult }> {
  const studentId = requireStudentId(ctx);
  const now = nowOf(d);
  if (!client.agreed) throw invalid("tests.mustAgree");
  if (!rateLimit(`test-start:${studentId}`, 10, 60_000, now.getTime()).ok) throw new AppError("rate_limited", "errors.rateLimited");
  const test = await visibleTest(d, studentId, testId);
  if (test.status !== "published" || windowState(test, now) !== "open") throw invalid("tests.notOpen");

  const attempts = await attemptsOf(d, testId, studentId);
  if (attempts.some((a) => a.status === "submitted" || a.status === "timed_out")) throw invalid("tests.alreadyCompleted");
  // A still-running attempt here means a second tab/window started the test.
  for (const a of attempts.filter((x) => x.status === "in_progress")) {
    await cancelWithViolation(ctx, d, a, test, studentId, "second_window", null, now);
  }
  if ((await violationCount(d, testId, studentId)).count >= test.max_violations) throw invalid("tests.locked");

  // Random selection: `per_topic` questions from every topic, shuffled, with shuffled options.
  const questions = (await d.sys.list("test_questions", { eq: { test_id: testId } })).sort((a, b) => a.position - b.position);
  const topics = [...new Set(questions.map((q) => q.topic))];
  let picked: TestQuestion[] = [];
  for (const topic of topics) {
    const pool = shuffle(questions.filter((q) => q.topic === topic), d.random);
    picked = picked.concat(test.per_topic ? pool.slice(0, test.per_topic) : pool);
  }
  picked = shuffle(picked, d.random);
  if (picked.length === 0) throw invalid("tests.noQuestions");

  const seconds = picked.map((q) => q.seconds ?? test.time_limits[q.type]);
  const totalMs = seconds.reduce((s, x) => s + x * 1000, 0) + picked.length * 1000;
  const nonce = randomBytes(24).toString("base64url");
  const attempt = await d.sys.insert("test_attempts", {
    test_id: testId,
    student_id: studentId,
    attempt_no: attempts.length + 1,
    status: "in_progress",
    started_at: iso(now),
    deadline_at: iso(new Date(now.getTime() + totalMs)),
    current_index: 0,
    item_count: picked.length,
    finished_at: null,
    cancel_reason: null,
    client_nonce: nonce,
    ip_hash: client.ip ? createHash("sha256").update(client.ip).digest("hex").slice(0, 16) : null,
    user_agent: client.userAgent?.slice(0, 400) ?? null,
    raw_score: null,
    raw_total: null,
    score: null,
    needs_manual: false,
  });
  for (const [position, q] of picked.entries()) {
    const order = q.options.map((_, i) => i);
    await d.sys.insert("test_attempt_items", {
      attempt_id: attempt.id,
      position,
      question_id: q.id,
      option_order: q.type === "true_false" ? order : shuffle(order, d.random),
      max_points: q.points,
      seconds: seconds[position],
      opened_at: null,
      deadline_at: null,
      answered_at: null,
      response: null,
      response_text: null,
      auto_points: null,
      manual_points: null,
      grader_comment: null,
    });
  }
  await sysAudit(d, ctx.user.id, "test.start", testId, { attempt_id: attempt.id, attempt_no: attempt.attempt_no, items: picked.length });
  return { attemptId: attempt.id, nonce, step: await step(d, attempt, test, now) };
}

/** Re-sends the current question (e.g. after a network hiccup). */
export async function currentStep(ctx: Ctx, d: EngineDeps, attemptId: string, nonce: string): Promise<StepResult> {
  const { attempt, test } = await ownedAttempt(ctx, d, attemptId, nonce);
  if (attempt.status !== "in_progress") return finished(d, attempt, test);
  return step(d, attempt, test, nowOf(d));
}

export async function answerQuestion(
  ctx: Ctx,
  d: EngineDeps,
  attemptId: string,
  nonce: string,
  position: number,
  answer: { choices?: number[]; text?: string | null },
): Promise<StepResult> {
  const { attempt, test } = await ownedAttempt(ctx, d, attemptId, nonce);
  const now = nowOf(d);
  if (attempt.status !== "in_progress") return finished(d, attempt, test);
  if (test.status !== "published") {
    const done = await finalize(d, attempt, test, "submitted", now);
    return finished(d, done, test);
  }
  if (!Number.isInteger(position) || position > attempt.current_index) throw invalid("validation.invalidSelection");
  if (position < attempt.current_index) return step(d, attempt, test, now); // duplicate click: already answered

  const item = await itemAt(d, attempt.id, position);
  if (!item || !item.opened_at || !item.deadline_at) return step(d, attempt, test, now);
  const q = await d.sys.get("test_questions", item.question_id);
  if (!q) throw notFound();

  const inTime = now.getTime() <= ms(item.deadline_at) + ANSWER_GRACE_MS;
  let response: number[] | null = null;
  let responseText: string | null = null;
  if (inTime) {
    if (isChoice(q.type)) {
      const display = [...new Set((answer.choices ?? []).filter((x) => Number.isInteger(x)))];
      if (display.some((x) => x < 0 || x >= item.option_order.length)) throw invalid("validation.invalidSelection");
      if (q.type !== "multiple" && display.length > 1) throw invalid("validation.invalidSelection");
      response = display.length ? display.map((x) => item.option_order[x]) : null;
    } else {
      const text = (answer.text ?? "").slice(0, 20000);
      responseText = text.trim() ? text : null;
    }
  }
  await d.sys.update("test_attempt_items", item.id, { response, response_text: responseText, answered_at: iso(now) });
  const next = await d.sys.update("test_attempts", attempt.id, { current_index: attempt.current_index + 1 });
  return step(d, next, test, now);
}

/** "Finish" button: unopened questions stay unanswered. */
export async function finishAttempt(ctx: Ctx, d: EngineDeps, attemptId: string, nonce: string): Promise<StepResult> {
  const { attempt, test } = await ownedAttempt(ctx, d, attemptId, nonce);
  if (attempt.status !== "in_progress") return finished(d, attempt, test);
  const done = await finalize(d, attempt, test, "submitted", nowOf(d));
  await sysAudit(d, ctx.user.id, "test.finish", test.id, { attempt_id: attempt.id });
  return finished(d, done, test);
}

async function cancelWithViolation(
  ctx: Ctx,
  d: EngineDeps,
  attempt: TestAttempt,
  test: Test,
  studentId: string,
  kind: ViolationKind,
  details: string | null,
  now: Date,
): Promise<ViolationOutcome> {
  await d.sys.update("test_attempts", attempt.id, { status: "cancelled", cancel_reason: kind, finished_at: iso(now) });
  // Stamped with the engine's clock, like the attempt it cancels.
  await d.sys.insert("test_violations", { test_id: test.id, student_id: studentId, attempt_id: attempt.id, kind, details, forgiven: false, created_at: iso(now) });
  const count = (await violationCount(d, test.id, studentId)).count;
  const locked = count >= test.max_violations;
  await sysAudit(d, ctx.user.id, "test.violation", test.id, { attempt_id: attempt.id, kind, count, locked });
  return { violations: count, maxViolations: test.max_violations, locked };
}

/** Called by the browser when it detects leaving the test (tab switch, fullscreen exit, devtools, …). */
export async function reportViolation(
  ctx: Ctx,
  d: EngineDeps,
  attemptId: string,
  nonce: string,
  kind: string,
  details?: string | null,
): Promise<ViolationOutcome> {
  const studentId = requireStudentId(ctx);
  const attempt = await d.sys.get("test_attempts", attemptId);
  if (!attempt || attempt.student_id !== studentId) throw notFound();
  const test = await d.sys.get("tests", attempt.test_id);
  if (!test) throw notFound();
  const k = (VIOLATION_KINDS as readonly string[]).includes(kind) ? (kind as ViolationKind) : "other";
  if (attempt.status !== "in_progress" || attempt.client_nonce !== nonce) {
    const count = (await violationCount(d, test.id, studentId)).count;
    return { violations: count, maxViolations: test.max_violations, locked: count >= test.max_violations };
  }
  return cancelWithViolation(ctx, d, attempt, test, studentId, k, details?.slice(0, 500) ?? null, nowOf(d));
}

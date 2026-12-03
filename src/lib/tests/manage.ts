import { invalid, notFound } from "@/lib/errors";
import { audit, byId, mustGet, nextCode, requireGrader, requireStaff, type Ctx } from "@/lib/services/core";
import type { Group, Test, TestAttempt, TestQuestion, TestStatus } from "@/lib/types";
import { fieldErrors } from "@/lib/validation";
import { buildResultView, gradeAttempt } from "./engine";
import { parseQuestionBank } from "./import";
import { ANSWER_GRACE_MS, DEFAULT_TIME_LIMITS, gradeFromPercent, isChoice, MINI_TEST_MAX_SCORE, round2 } from "./rules";
import { questionSchema, questionShapeIssue, testSettingsSchema, type QuestionInput, type TestSettingsInput } from "./schemas";

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

export async function listTests(ctx: Ctx, p: { subject?: string; status?: string } = {}) {
  requireStaff(ctx);
  const [tests, subjects, groups, targets, questions, attempts, violations, memberships] = await Promise.all([
    ctx.repo.list("tests", { order: { column: "opens_at", ascending: false } }),
    ctx.repo.list("subjects"),
    ctx.repo.list("groups"),
    ctx.repo.list("test_groups"),
    ctx.repo.list("test_questions"),
    ctx.repo.list("test_attempts"),
    ctx.repo.list("test_violations", { eq: { forgiven: false } }),
    ctx.repo.list("group_memberships"),
  ]);
  const subj = byId(subjects);
  const grp = byId(groups);
  return tests
    .filter((t) => (!p.subject || t.subject_id === p.subject) && (!p.status || t.status === p.status))
    .map((t) => {
      const gids = targets.filter((x) => x.test_id === t.id).map((x) => x.group_id);
      const expected = new Set(memberships.filter((m) => gids.includes(m.group_id)).map((m) => m.student_id));
      const done = new Set(attempts.filter((a) => a.test_id === t.id && (a.status === "submitted" || a.status === "timed_out")).map((a) => a.student_id));
      return {
        test: t,
        subject: subj.get(t.subject_id) ?? null,
        groups: gids.map((g) => grp.get(g)).filter((g): g is Group => Boolean(g)),
        questionCount: questions.filter((q) => q.test_id === t.id).length,
        expected: expected.size,
        completed: done.size,
        violations: violations.filter((v) => v.test_id === t.id).length,
      };
    });
}

export async function getTestDetail(ctx: Ctx, id: string) {
  requireStaff(ctx);
  const test = await mustGet(ctx, "tests", id);
  const [subject, targets, groups, questions, attempts] = await Promise.all([
    ctx.repo.get("subjects", test.subject_id),
    ctx.repo.list("test_groups", { eq: { test_id: id } }),
    ctx.repo.list("groups", { order: { column: "name" } }),
    ctx.repo.list("test_questions", { eq: { test_id: id }, order: { column: "position" } }),
    ctx.repo.list("test_attempts", { eq: { test_id: id }, limit: 1 }),
  ]);
  const gids = targets.map((t) => t.group_id);
  const topics = [...new Set(questions.map((q) => q.topic))].map((topic) => {
    const qs = questions.filter((q) => q.topic === topic);
    return { topic, count: qs.length, drawn: test.per_topic ? Math.min(test.per_topic, qs.length) : qs.length };
  });
  return {
    test,
    subject,
    groups: groups.filter((g) => gids.includes(g.id)),
    allGroups: groups,
    questions,
    topics,
    drawnCount: topics.reduce((s, t) => s + t.drawn, 0),
    hasAttempts: attempts.length > 0,
  };
}

function parseSettings(input: TestSettingsInput) {
  const parsed = testSettingsSchema.safeParse(input);
  if (!parsed.success) throw invalid("validation.required", fieldErrors(parsed.error));
  return parsed.data;
}

async function setGroups(ctx: Ctx, testId: string, groupIds: string[]) {
  const current = await ctx.repo.list("test_groups", { eq: { test_id: testId } });
  for (const g of current) if (!groupIds.includes(g.group_id)) await ctx.repo.remove("test_groups", g.id);
  for (const gid of groupIds) if (!current.some((g) => g.group_id === gid)) await ctx.repo.insert("test_groups", { test_id: testId, group_id: gid });
}

/** Rules a test must satisfy before students can see it. */
async function assertPublishable(ctx: Ctx, test: Test) {
  const [groups, questions] = await Promise.all([
    ctx.repo.list("test_groups", { eq: { test_id: test.id } }),
    ctx.repo.list("test_questions", { eq: { test_id: test.id } }),
  ]);
  if (groups.length === 0) throw invalid("assignments.publishRequiresGroups", { group_ids: "assignments.publishRequiresGroups" });
  if (!test.opens_at || !test.closes_at) throw invalid("tests.windowRequired", { opens_at: "tests.windowRequired" });
  if (questions.length === 0) throw invalid("tests.noQuestions");
  for (const q of questions) {
    if (questionShapeIssue(q.type, q.options, q.correct, q.case_text)) throw invalid("tests.invalidQuestionInBank");
  }
}

export async function createTest(ctx: Ctx, input: TestSettingsInput): Promise<Test> {
  requireStaff(ctx);
  const { group_ids, ...data } = parseSettings(input);
  await mustGet(ctx, "subjects", data.subject_id);
  const test = await ctx.repo.insert("tests", {
    ...data,
    code: await nextCode(ctx, "tests", "TST-", 4),
    results_released: false,
    status: "draft",
    created_by: ctx.user.id,
  });
  await setGroups(ctx, test.id, group_ids);
  await audit(ctx, "test.create", "tests", test.id, { code: test.code });
  return test;
}

export async function updateTest(ctx: Ctx, id: string, input: TestSettingsInput): Promise<Test> {
  requireStaff(ctx);
  await mustGet(ctx, "tests", id);
  const { group_ids, ...data } = parseSettings(input);
  await mustGet(ctx, "subjects", data.subject_id);
  const test = await ctx.repo.update("tests", id, data);
  await setGroups(ctx, id, group_ids);
  if (test.status === "published") await assertPublishable(ctx, test);
  await audit(ctx, "test.update", "tests", id, { code: test.code });
  return test;
}

export async function setTestStatus(ctx: Ctx, id: string, status: TestStatus): Promise<Test> {
  requireStaff(ctx);
  const test = await mustGet(ctx, "tests", id);
  if (status === "published") await assertPublishable(ctx, test);
  const updated = await ctx.repo.update("tests", id, { status });
  await audit(ctx, `test.${status}`, "tests", id, { from: test.status, to: status });
  return updated;
}

export async function deleteTest(ctx: Ctx, id: string): Promise<void> {
  requireStaff(ctx);
  const test = await mustGet(ctx, "tests", id);
  // Attempts first: their items reference the questions that the test cascade removes.
  for (const a of await ctx.repo.list("test_attempts", { eq: { test_id: id } })) await ctx.repo.remove("test_attempts", a.id);
  await ctx.repo.remove("tests", id);
  await audit(ctx, "test.delete", "tests", id, { code: test.code });
}

export async function duplicateTest(ctx: Ctx, id: string): Promise<Test> {
  requireStaff(ctx);
  const src = await mustGet(ctx, "tests", id);
  const [targets, questions] = await Promise.all([
    ctx.repo.list("test_groups", { eq: { test_id: id } }),
    ctx.repo.list("test_questions", { eq: { test_id: id }, order: { column: "position" } }),
  ]);
  const copy = await ctx.repo.insert("tests", {
    code: await nextCode(ctx, "tests", "TST-", 4),
    title: `${src.title} (2)`.slice(0, 200),
    subject_id: src.subject_id,
    description: src.description,
    language: src.language,
    opens_at: null,
    closes_at: null,
    per_topic: src.per_topic,
    max_score: src.max_score,
    time_limits: src.time_limits,
    max_violations: src.max_violations,
    lens_mode: src.lens_mode,
    require_fullscreen: src.require_fullscreen,
    show_score_immediately: src.show_score_immediately,
    results_released: false,
    status: "draft",
    created_by: ctx.user.id,
  });
  await setGroups(ctx, copy.id, targets.map((t) => t.group_id));
  for (const q of questions) {
    await ctx.repo.insert("test_questions", {
      test_id: copy.id,
      topic: q.topic,
      type: q.type,
      case_text: q.case_text,
      prompt: q.prompt,
      options: q.options,
      correct: q.correct,
      points: q.points,
      seconds: q.seconds,
      position: q.position,
    });
  }
  await audit(ctx, "test.duplicate", "tests", copy.id, { from: src.code });
  return copy;
}

// ---------------------------------------------------------------------------
// Questions
// ---------------------------------------------------------------------------

function parseQuestion(input: QuestionInput) {
  const raw = { ...input } as QuestionInput;
  if (raw.type === "case_open") {
    raw.options = [];
    raw.correct = [];
  }
  const parsed = questionSchema.safeParse(raw);
  if (!parsed.success) throw invalid("validation.required", fieldErrors(parsed.error));
  return parsed.data;
}

/** Re-grades finished attempts that used a question (e.g. after the answer key was corrected). */
async function regradeQuestionUsers(ctx: Ctx, question: TestQuestion) {
  const items = await ctx.repo.list("test_attempt_items", { eq: { question_id: question.id } });
  const test = await mustGet(ctx, "tests", question.test_id);
  const attemptIds = [...new Set(items.map((i) => i.attempt_id))];
  for (const aid of attemptIds) {
    const a = await ctx.repo.get("test_attempts", aid);
    if (a && (a.status === "submitted" || a.status === "timed_out")) await gradeAttempt(ctx.repo, a, test);
  }
  return attemptIds.length;
}

export async function saveQuestion(ctx: Ctx, testId: string, questionId: string | null, input: QuestionInput): Promise<TestQuestion> {
  requireStaff(ctx);
  await mustGet(ctx, "tests", testId);
  const data = parseQuestion(input);
  let q: TestQuestion;
  if (questionId) {
    const existing = await mustGet(ctx, "test_questions", questionId);
    if (existing.test_id !== testId) throw notFound();
    q = await ctx.repo.update("test_questions", questionId, data);
    const regraded = await regradeQuestionUsers(ctx, q);
    await audit(ctx, "test.question_update", "tests", testId, { question_id: q.id, regraded_attempts: regraded });
  } else {
    const count = (await ctx.repo.list("test_questions", { eq: { test_id: testId } })).length;
    q = await ctx.repo.insert("test_questions", { ...data, test_id: testId, position: count });
    await audit(ctx, "test.question_create", "tests", testId, { question_id: q.id });
  }
  return q;
}

export async function deleteQuestion(ctx: Ctx, questionId: string): Promise<void> {
  requireStaff(ctx);
  const q = await mustGet(ctx, "test_questions", questionId);
  const used = await ctx.repo.list("test_attempt_items", { eq: { question_id: questionId }, limit: 1 });
  if (used.length > 0) throw invalid("tests.questionInUse");
  await ctx.repo.remove("test_questions", questionId);
  await audit(ctx, "test.question_delete", "tests", q.test_id, { question_id: questionId });
}

export async function importQuestions(ctx: Ctx, testId: string, json: string, mode: "append" | "replace") {
  requireStaff(ctx);
  await mustGet(ctx, "tests", testId);
  const parsed = parseQuestionBank(json);
  if (parsed.questions.length === 0) {
    throw invalid(parsed.errors[0]?.message ?? "tests.importInvalidJson");
  }
  const existing = await ctx.repo.list("test_questions", { eq: { test_id: testId } });
  if (mode === "replace") {
    if ((await ctx.repo.list("test_attempts", { eq: { test_id: testId }, limit: 1 })).length > 0) throw invalid("tests.questionInUse");
    for (const q of existing) await ctx.repo.remove("test_questions", q.id);
  }
  let position = mode === "replace" ? 0 : existing.length;
  for (const q of parsed.questions) await ctx.repo.insert("test_questions", { ...q, test_id: testId, position: position++ });
  await audit(ctx, "test.import", "tests", testId, { imported: parsed.questions.length, skipped: parsed.errors.length, mode });
  return { imported: parsed.questions.length, skipped: parsed.errors.length, errors: parsed.errors.slice(0, 20) };
}

// ---------------------------------------------------------------------------
// Results, review and integrity
// ---------------------------------------------------------------------------

/** Attempts whose time ran out while nobody was looking are graded as "timed out". */
async function closeStaleAttempts(ctx: Ctx, test: Test, attempts: TestAttempt[], now: Date) {
  for (const a of attempts) {
    if (a.status === "in_progress" && now.getTime() > new Date(a.deadline_at).getTime() + ANSWER_GRACE_MS) {
      const updated = await ctx.repo.update("test_attempts", a.id, { status: "timed_out", finished_at: now.toISOString() });
      Object.assign(a, await gradeAttempt(ctx.repo, updated, test));
    }
  }
}

export async function getTestResults(ctx: Ctx, testId: string, now = new Date()) {
  requireStaff(ctx);
  const test = await mustGet(ctx, "tests", testId);
  const [targets, memberships, students, attempts, violations] = await Promise.all([
    ctx.repo.list("test_groups", { eq: { test_id: testId } }),
    ctx.repo.list("group_memberships"),
    ctx.repo.list("students", { order: { column: "student_code" } }),
    ctx.repo.list("test_attempts", { eq: { test_id: testId } }),
    ctx.repo.list("test_violations", { eq: { test_id: testId } }),
  ]);
  await closeStaleAttempts(ctx, test, attempts, now);
  const gids = targets.map((t) => t.group_id);
  const expected = new Set(memberships.filter((m) => gids.includes(m.group_id)).map((m) => m.student_id));
  for (const a of attempts) expected.add(a.student_id);
  const rows = students
    .filter((s) => expected.has(s.id))
    .map((s) => {
      const mine = attempts.filter((a) => a.student_id === s.id).sort((a, b) => b.attempt_no - a.attempt_no);
      const done = mine.find((a) => a.status === "submitted" || a.status === "timed_out") ?? null;
      const running = mine.find((a) => a.status === "in_progress") ?? null;
      const v = violations.filter((x) => x.student_id === s.id);
      const active = v.filter((x) => !x.forgiven).length;
      const percent = done?.raw_total ? round2(((done.raw_score ?? 0) / done.raw_total) * 100) : null;
      const state: "completed" | "in_progress" | "locked" | "not_started" = done
        ? "completed"
        : running
          ? "in_progress"
          : active >= test.max_violations
            ? "locked"
            : "not_started";
      return {
        student: s,
        state,
        attempt: done ?? running ?? mine[0] ?? null,
        attempts: mine.length,
        violations: active,
        violationsTotal: v.length,
        score: done?.score ?? null,
        percent,
        grade: gradeFromPercent(percent),
        needsManual: done?.needs_manual ?? false,
      };
    });
  const scores = rows.map((r) => r.score).filter((x): x is number => x !== null);
  return {
    test,
    rows,
    stats: {
      expected: rows.length,
      completed: rows.filter((r) => r.state === "completed").length,
      locked: rows.filter((r) => r.state === "locked").length,
      needsManual: rows.filter((r) => r.needsManual).length,
      average: scores.length ? round2(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    },
    violations: violations.sort((a, b) => b.created_at.localeCompare(a.created_at)),
  };
}

export async function getAttemptReview(ctx: Ctx, attemptId: string) {
  requireStaff(ctx);
  const attempt = await mustGet(ctx, "test_attempts", attemptId);
  const test = await mustGet(ctx, "tests", attempt.test_id);
  const [student, items, questions, violations, allAttempts] = await Promise.all([
    ctx.repo.get("students", attempt.student_id),
    ctx.repo.list("test_attempt_items", { eq: { attempt_id: attemptId }, order: { column: "position" } }),
    ctx.repo.list("test_questions", { eq: { test_id: test.id } }),
    ctx.repo.list("test_violations", { eq: { test_id: test.id, student_id: attempt.student_id } }),
    ctx.repo.list("test_attempts", { eq: { test_id: test.id, student_id: attempt.student_id }, order: { column: "attempt_no" } }),
  ]);
  const qmap = byId(questions);
  return {
    attempt,
    test,
    student,
    result: attempt.status === "submitted" || attempt.status === "timed_out" ? await buildResultView(ctx.repo, attempt, test, true) : null,
    items: items.map((item) => ({ item, question: qmap.get(item.question_id) ?? null })),
    violations: violations.sort((a, b) => a.created_at.localeCompare(b.created_at)),
    attempts: allAttempts,
  };
}

export async function gradeOpenAnswer(ctx: Ctx, itemId: string, points: number | string, comment: string | null) {
  requireGrader(ctx);
  const item = await mustGet(ctx, "test_attempt_items", itemId);
  const attempt = await mustGet(ctx, "test_attempts", item.attempt_id);
  const test = await mustGet(ctx, "tests", attempt.test_id);
  const q = await ctx.repo.get("test_questions", item.question_id);
  if (q && isChoice(q.type)) throw invalid("tests.autoGradedQuestion");
  const p = Number(points);
  if (!Number.isFinite(p) || p < 0 || p > item.max_points) {
    throw invalid(`validation.scoreRange|${JSON.stringify({ max: item.max_points })}`, { points: `validation.scoreRange|${JSON.stringify({ max: item.max_points })}` });
  }
  await ctx.repo.update("test_attempt_items", itemId, { manual_points: round2(p), grader_comment: comment?.trim().slice(0, 4000) || null });
  const updated = await gradeAttempt(ctx.repo, attempt, test);
  await audit(ctx, "test.grade_open", "tests", test.id, { attempt_id: attempt.id, item_id: itemId, points: round2(p), score: updated.score });
  return updated;
}

export async function setResultsReleased(ctx: Ctx, testId: string, released: boolean) {
  requireGrader(ctx);
  const t = await mustGet(ctx, "tests", testId);
  await ctx.repo.update("tests", testId, { results_released: released });
  await audit(ctx, released ? "test.results_release" : "test.results_hide", "tests", testId, { code: t.code });
}

/** Forgives the student's violations so they can start again. */
export async function unlockStudent(ctx: Ctx, testId: string, studentId: string) {
  requireStaff(ctx);
  await mustGet(ctx, "tests", testId);
  const v = await ctx.repo.list("test_violations", { eq: { test_id: testId, student_id: studentId, forgiven: false } });
  for (const x of v) await ctx.repo.update("test_violations", x.id, { forgiven: true });
  await audit(ctx, "test.unlock", "tests", testId, { student_id: studentId, forgiven: v.length });
  return v.length;
}

/** Voids the student's finished attempt(s) so they may take the test again. */
export async function allowRetake(ctx: Ctx, testId: string, studentId: string) {
  requireGrader(ctx);
  await mustGet(ctx, "tests", testId);
  const done = (await ctx.repo.list("test_attempts", { eq: { test_id: testId, student_id: studentId } })).filter(
    (a) => a.status === "submitted" || a.status === "timed_out",
  );
  for (const a of done) await ctx.repo.update("test_attempts", a.id, { status: "voided" });
  await audit(ctx, "test.allow_retake", "tests", testId, { student_id: studentId, voided: done.length });
  return done.length;
}

export const DEFAULT_TEST_SETTINGS = {
  max_score: MINI_TEST_MAX_SCORE,
  time_limits: DEFAULT_TIME_LIMITS,
  max_violations: 3,
  lens_mode: true,
  require_fullscreen: true,
  show_score_immediately: true,
};

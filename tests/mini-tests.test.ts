import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/errors";
import { answerQuestion, currentStep, finishAttempt, listTestsForStudent, openTest, reportViolation, startAttempt, type EngineDeps, type StepResult } from "@/lib/tests/engine";
import { parseQuestionBank } from "@/lib/tests/import";
import { allowRetake, createTest, getAttemptReview, getTestResults, gradeOpenAnswer, importQuestions, saveQuestion, setResultsReleased, setTestStatus, unlockStudent } from "@/lib/tests/manage";
import { classifyWindows, planMiniTests, saveTerm, termWindows, getMiniTestPlan } from "@/lib/tests/plan";
import { DEFAULT_TIME_LIMITS } from "@/lib/tests/rules";
import { world } from "./helpers";

const T0 = new Date("2030-03-02T08:00:00Z");
const at = (sec: number) => new Date(T0.getTime() + sec * 1000);

/** Bank in the original HTML test's compact format: 2 topics × 4 questions + kazus. */
function bank() {
  const q = (t: number, y: string, n: number, extra: Record<string, unknown> = {}) => ({
    t,
    y,
    q: `Savol ${t}.${n} (${y})`,
    o: y === "tf" ? ["To‘g‘ri", "Noto‘g‘ri"] : ["A javob", "B javob", "C javob", "D javob"],
    a: y === "m" ? [0, 2] : [0],
    ...extra,
  });
  return JSON.stringify({
    topics: { "7": "Byudjet jarayoni", "8": "Soliq tizimi" },
    questions: [
      q(7, "s", 1),
      q(7, "s", 2),
      q(7, "m", 3),
      q(7, "tf", 4),
      q(8, "s", 1),
      q(8, "s", 2),
      q(8, "c", 3, { c: "Kazus: vazirlik smetadagi mablag‘ni keyingi yilga o‘tkazmoqchi." }),
      q(8, "tf", 4),
    ],
  });
}

async function setup(perTopic: number | null = 2) {
  const w = await world();
  const groups = await w.repo.list("groups");
  const law101 = groups.find((g) => g.name === "LAW-101")!;
  const subject = (await w.repo.list("subjects")).find((s) => s.code === "FIN")!;
  const test = await createTest(w.lecturer, {
    title: "Mini-test (sinov)",
    subject_id: subject.id,
    group_ids: [law101.id],
    language: "uz",
    opens_at: at(-3600).toISOString(),
    closes_at: at(7 * 86400).toISOString(),
    per_topic: perTopic,
    max_score: 40,
    time_limits: DEFAULT_TIME_LIMITS,
    max_violations: 3,
    lens_mode: true,
    require_fullscreen: true,
    show_score_immediately: true,
  });
  const imp = await importQuestions(w.lecturer, test.id, bank(), "append");
  expect(imp.imported).toBe(8);
  await setTestStatus(w.lecturer, test.id, "published");
  let clock = T0;
  const deps: EngineDeps = { sys: w.repo, now: () => clock };
  const setClock = (d: Date) => (clock = d);
  return { w, test, deps, setClock, law101 };
}

const question = (s: StepResult) => {
  if (s.kind !== "question") throw new Error("expected a question");
  return s.question;
};

describe("question bank import (original HTML test format)", () => {
  it("maps compact fields, topics and default weights", () => {
    const r = parseQuestionBank(bank());
    expect(r.errors).toEqual([]);
    expect(r.questions).toHaveLength(8);
    expect(r.questions[0]).toMatchObject({ topic: "7-mavzu. Byudjet jarayoni", type: "single", points: 1 });
    expect(r.questions[2]).toMatchObject({ type: "multiple", points: 2, correct: [0, 2] });
    expect(r.questions[6]).toMatchObject({ type: "case", points: 2 });
    expect(r.questions[6].case_text).toContain("Kazus");
  });

  it("rejects broken JSON and invalid questions with reasons", () => {
    expect(parseQuestionBank("{oops").errors[0].message).toBe("tests.importInvalidJson");
    const r = parseQuestionBank(JSON.stringify([{ t: 1, y: "s", q: "x", o: ["a"], a: [0] }, { t: 1, y: "zz", q: "x" }, { t: 1, y: "s", q: "ok", o: ["a", "b"], a: [5] }]));
    expect(r.questions).toHaveLength(0);
    expect(r.errors.map((e) => e.message)).toEqual(["tests.optionsRequired", "tests.importUnknownType", "tests.correctRequired"]);
  });
});

describe("mini-test engine: integrity rules", () => {
  it("draws per-topic random questions, one at a time, with no answer key sent to the browser", async () => {
    const { w, test, deps } = await setup(2);
    const ov = await openTest(w.student1, deps, test.id);
    expect(ov.canStart).toBe(true);
    expect(ov.test.questionCount).toBe(4); // 2 topics × 2
    const s = await startAttempt(w.student1, deps, test.id, { agreed: true });
    const q = question(s.step);
    expect(q.total).toBe(4);
    expect(q.position).toBe(0);
    const payload = JSON.stringify(s.step);
    expect(payload).not.toContain("correct");
    expect(payload).not.toMatch(/"a":/);
    // only the current question exists in the browser; items record the per-topic draw
    const items = await w.repo.list("test_attempt_items", { eq: { attempt_id: s.attemptId } });
    const qs = await w.repo.list("test_questions", { eq: { test_id: test.id } });
    const topics = items.map((i) => qs.find((x) => x.id === i.question_id)!.topic);
    expect(topics.filter((t) => t.startsWith("7")).length).toBe(2);
    expect(topics.filter((t) => t.startsWith("8")).length).toBe(2);
    expect(items.filter((i) => i.opened_at).length).toBe(1); // later questions not even opened
  });

  it("requires agreeing to the rules and an open window", async () => {
    const { w, test, deps, setClock } = await setup();
    await expect(startAttempt(w.student1, deps, test.id, { agreed: false })).rejects.toSatisfy((e: unknown) => (e as AppError).messageKey === "tests.mustAgree");
    setClock(at(8 * 86400));
    await expect(startAttempt(w.student1, deps, test.id, { agreed: true })).rejects.toSatisfy((e: unknown) => (e as AppError).messageKey === "tests.notOpen");
  });

  it("is invisible to students of other groups and while in draft", async () => {
    const { w, test, deps } = await setup();
    await expect(openTest(w.student2, deps, test.id)).rejects.toSatisfy((e: unknown) => (e as AppError).code === "not_found");
    await setTestStatus(w.lecturer, test.id, "draft");
    await expect(openTest(w.student1, deps, test.id)).rejects.toSatisfy((e: unknown) => (e as AppError).code === "not_found");
    expect((await listTestsForStudent(w.student1, deps)).map((x) => x.test.id)).not.toContain(test.id);
  });

  it("is forward-only and time-limited per question on the server", async () => {
    const { w, test, deps, setClock } = await setup(null);
    const s = await startAttempt(w.student1, deps, test.id, { agreed: true });
    const q0 = question(s.step);
    // answering a future question is refused
    await expect(answerQuestion(w.student1, deps, s.attemptId, s.nonce, 3, { choices: [0] })).rejects.toBeInstanceOf(AppError);
    setClock(at(5));
    const next = question(await answerQuestion(w.student1, deps, s.attemptId, s.nonce, q0.position, { choices: [0] }));
    expect(next.position).toBe(1);
    // re-answering the previous question is a no-op (cannot change earlier answers)
    const again = question(await answerQuestion(w.student1, deps, s.attemptId, s.nonce, 0, { choices: [1] }));
    expect(again.position).toBe(1);
    const item0 = (await w.repo.list("test_attempt_items", { eq: { attempt_id: s.attemptId, position: 0 } }))[0];
    expect(item0.response).not.toBeNull();
    // waiting past the question's time: the late answer is not counted
    setClock(at(5 + next.secondsLeft + 10));
    const after = await answerQuestion(w.student1, deps, s.attemptId, s.nonce, 1, { choices: [0] });
    const item1 = (await w.repo.list("test_attempt_items", { eq: { attempt_id: s.attemptId, position: 1 } }))[0];
    expect(item1.response).toBeNull();
    expect(question(after).position).toBe(2);
  });

  it("binds the attempt to the starting tab (token) and treats a reload/second window as a violation", async () => {
    const { w, test, deps } = await setup();
    const s = await startAttempt(w.student1, deps, test.id, { agreed: true });
    await expect(currentStep(w.student1, deps, s.attemptId, "stolen-token-xxxxxxxx")).rejects.toSatisfy((e: unknown) => (e as AppError).messageKey === "tests.sessionMismatch");
    const ov = await openTest(w.student1, deps, test.id); // the page was opened again
    expect(ov.abandoned).toBe(true);
    expect(ov.violations).toBe(1);
    expect((await w.repo.get("test_attempts", s.attemptId))!.status).toBe("cancelled");
  });

  it("a violation cancels the attempt, the restart gets new random questions, and the 3rd violation locks the student", async () => {
    const { w, test, deps } = await setup(2);
    const a1 = await startAttempt(w.student1, deps, test.id, { agreed: true });
    expect(await reportViolation(w.student1, deps, a1.attemptId, a1.nonce, "tab_hidden")).toMatchObject({ violations: 1, locked: false });
    // a stale report for a finished attempt does not count twice
    expect(await reportViolation(w.student1, deps, a1.attemptId, a1.nonce, "tab_hidden")).toMatchObject({ violations: 1 });
    const a2 = await startAttempt(w.student1, deps, test.id, { agreed: true });
    expect(a2.attemptId).not.toBe(a1.attemptId);
    expect((await w.repo.get("test_attempts", a2.attemptId))!.attempt_no).toBe(2);
    await reportViolation(w.student1, deps, a2.attemptId, a2.nonce, "fullscreen_exit");
    const a3 = await startAttempt(w.student1, deps, test.id, { agreed: true });
    expect(await reportViolation(w.student1, deps, a3.attemptId, a3.nonce, "devtools")).toMatchObject({ violations: 3, locked: true });
    await expect(startAttempt(w.student1, deps, test.id, { agreed: true })).rejects.toSatisfy((e: unknown) => (e as AppError).messageKey === "tests.locked");
    const results = await getTestResults(w.lecturer, test.id, T0);
    expect(results.rows.find((r) => r.student.id === w.student1.user.student_id)!.state).toBe("locked");
    // lecturer unlocks → the student may start again
    expect(await unlockStudent(w.lecturer, test.id, w.student1.user.student_id!)).toBe(3);
    expect((await startAttempt(w.student1, deps, test.id, { agreed: true })).attemptId).toBeTruthy();
  });

  it("grades all-or-nothing, scales to 40 and allows one completed attempt", async () => {
    const { w, test, deps, setClock } = await setup(null);
    const qs = await w.repo.list("test_questions", { eq: { test_id: test.id } });
    const s = await startAttempt(w.student1, deps, test.id, { agreed: true });
    let st: StepResult = s.step;
    let t = 0;
    let answered = 0;
    while (st.kind === "question") {
      const view = st.question;
      const item = (await w.repo.list("test_attempt_items", { eq: { attempt_id: s.attemptId, position: view.position } }))[0];
      const q = qs.find((x) => x.id === item.question_id)!;
      // answer correctly except for the multiple-choice question (only one of two right options)
      const display = (orig: number) => item.option_order.indexOf(orig);
      const choices = q.type === "multiple" ? [display(q.correct[0])] : q.correct.map(display);
      t += 3;
      setClock(at(t));
      st = await answerQuestion(w.student1, deps, s.attemptId, s.nonce, view.position, { choices });
      answered++;
    }
    expect(answered).toBe(8);
    if (st.kind !== "finished" || !st.result) throw new Error("expected a visible result");
    // raw: 10 total points (6 singles/tf/case ×1… see weights) — multiple (2 pts) is wrong
    const total = qs.reduce((x, q) => x + q.points, 0);
    expect(st.result.rawTotal).toBe(total);
    expect(st.result.rawScore).toBe(total - 2);
    expect(st.result.score).toBe(Math.round(((total - 2) / total) * 40 * 100) / 100);
    expect(st.result.maxScore).toBe(40);
    expect(st.result.items).toBeNull(); // per-question details only after release
    await expect(startAttempt(w.student1, deps, test.id, { agreed: true })).rejects.toSatisfy((e: unknown) => (e as AppError).messageKey === "tests.alreadyCompleted");
    await setResultsReleased(w.lecturer, test.id, true);
    const ov = await openTest(w.student1, deps, test.id);
    expect(ov.result!.items).toHaveLength(8);
    expect(JSON.stringify(ov.result)).not.toContain('"correct"');
    // lecturer allows a retake
    expect(await allowRetake(w.lecturer, test.id, w.student1.user.student_id!)).toBe(1);
    expect((await openTest(w.student1, deps, test.id)).canStart).toBe(true);
  });

  it("written kazus answers wait for the lecturer, then the score is recomputed", async () => {
    const { w, test, deps, setClock } = await setup(null);
    await saveQuestion(w.lecturer, test.id, null, {
      topic: "9-mavzu. Kazus",
      type: "case_open",
      case_text: "Fuqaro soliq organining qaroriga shikoyat qilmoqchi.",
      prompt: "Huquqiy baho bering.",
      points: 5,
    });
    const s = await startAttempt(w.student1, deps, test.id, { agreed: true });
    let st: StepResult = s.step;
    let t = 0;
    while (st.kind === "question") {
      t += 2;
      setClock(at(t));
      const v = st.question;
      st = await answerQuestion(w.student1, deps, s.attemptId, s.nonce, v.position, v.type === "case_open" ? { text: "Soliq kodeksiga ko‘ra shikoyat qilish huquqi bor…" } : { choices: [] });
    }
    if (st.kind !== "finished" || !st.result) throw new Error("expected result");
    expect(st.result.needsManual).toBe(true);
    const review = await getAttemptReview(w.lecturer, s.attemptId);
    const open = review.items.find((x) => x.question?.type === "case_open")!;
    expect(open.item.response_text).toContain("Soliq kodeksiga");
    await expect(gradeOpenAnswer(w.lecturer, open.item.id, 6, null)).rejects.toBeInstanceOf(AppError); // > max 5
    const graded = await gradeOpenAnswer(w.lecturer, open.item.id, 4, "Asosli");
    expect(graded.needs_manual).toBe(false);
    expect(graded.raw_score).toBe(4);
  });

  it("finishing early leaves unopened questions unanswered", async () => {
    const { w, test, deps } = await setup(null);
    const s = await startAttempt(w.student1, deps, test.id, { agreed: true });
    const done = await finishAttempt(w.student1, deps, s.attemptId, s.nonce);
    expect(done.kind).toBe("finished");
    const a = (await w.repo.get("test_attempts", s.attemptId))!;
    expect(a.status).toBe("submitted");
    expect(a.raw_score).toBe(0);
  });
});

describe("3-week mini-test plan", () => {
  const term = { starts_on: "2030-02-04", ends_on: "2030-05-31" };

  it("splits the term into 21-day windows", () => {
    const ws = termWindows(term, new Date("2030-03-02T08:00:00Z"));
    expect(ws.length).toBe(6);
    expect((ws[1].start.getTime() - ws[0].start.getTime()) / 86_400_000).toBe(21);
    expect(ws.map((w) => w.state)).toEqual(["past", "current", "future", "future", "future", "future"]);
  });

  it("adds a remainder of less than a week to the last window", () => {
    const days = (w: { start: Date; end: Date }) => (w.end.getTime() - w.start.getTime()) / 86_400_000;
    // 106 days = 5 × 21 + 1: the single leftover day joins window 5 (22 days)
    const short = termWindows({ starts_on: "2030-02-04", ends_on: "2030-05-20" }, new Date("2030-02-05T08:00:00Z"));
    expect(short.map(days)).toEqual([21, 21, 21, 21, 22]);
    // 112 days = 5 × 21 + 7: a full week left is a window of its own
    const week = termWindows({ starts_on: "2030-02-04", ends_on: "2030-05-26" }, new Date("2030-02-05T08:00:00Z"));
    expect(week.map(days)).toEqual([21, 21, 21, 21, 21, 7]);
    // a term shorter than a week is still one window
    expect(termWindows({ starts_on: "2030-02-04", ends_on: "2030-02-06" }, new Date("2030-02-05T08:00:00Z")).map(days)).toEqual([3]);
  });

  it("classifies windows as done / planned / missing / due / upcoming", () => {
    const ws = termWindows(term, new Date("2030-03-02T08:00:00Z"));
    const cells = classifyWindows(ws, [
      { id: "a", code: "T1", title: "x", status: "draft", opens_at: "2030-03-10T04:00:00Z" },
      { id: "b", code: "T2", title: "y", status: "published", opens_at: "2030-03-25T04:00:00Z" },
    ]);
    expect(cells.map((c) => c.state)).toEqual(["missing", "planned", "done", "upcoming", "upcoming", "upcoming"]);
  });

  it("plans draft 40-point tests for uncovered windows and reports gaps", async () => {
    const w = await world();
    const now = new Date("2030-03-02T08:00:00Z");
    await saveTerm(w.lecturer, null, { name: "Bahorgi semestr", ...term });
    const admin = (await w.repo.list("subjects")).find((s) => s.code === "ADMIN")!;
    const law102 = (await w.repo.list("groups")).find((g) => g.name === "LAW-102")!;
    const before = await getMiniTestPlan(w.lecturer, now);
    const row = before.rows.find((r) => r.subject.id === admin.id && r.group.id === law102.id)!;
    expect(row.cells.map((c) => c.state)).toEqual(["missing", "due", "upcoming", "upcoming", "upcoming", "upcoming"]);
    const created = await planMiniTests(w.lecturer, admin.id, [law102.id], now);
    expect(created).toBe(5); // current + 4 future windows
    const drafts = (await w.repo.list("tests", { eq: { subject_id: admin.id } })).filter((t) => t.status === "draft");
    expect(drafts.every((t) => t.max_score === 40)).toBe(true);
    const after = await getMiniTestPlan(w.lecturer, now);
    expect(after.rows.find((r) => r.subject.id === admin.id && r.group.id === law102.id)!.cells.map((c) => c.state)).toEqual([
      "missing",
      "planned",
      "planned",
      "planned",
      "planned",
      "planned",
    ]);
    expect(await planMiniTests(w.lecturer, admin.id, [law102.id], now)).toBe(0); // idempotent
  });
});

describe("fictional demo seed: mini-tests", () => {
  const byTitle = async (w: Awaited<ReturnType<typeof world>>, prefix: string) => (await w.repo.list("tests")).find((t) => t.title.startsWith(prefix))!;

  it("contains a finished test with results, a locked student and graded written cases", async () => {
    const w = await world();
    const fin = await byTitle(w, "Moliya huquqi");
    expect(fin).toMatchObject({ status: "closed", results_released: true, max_score: 40 });
    const r = await getTestResults(w.lecturer, fin.id);
    const row = (code: string) => r.rows.find((x) => x.student.student_code === code)!;
    expect(row("DEMO-23-0010")).toMatchObject({ state: "completed", violations: 0, needsManual: false });
    expect(row("DEMO-23-0011")).toMatchObject({ state: "completed", violations: 1, attempts: 2 });
    expect(row("DEMO-23-0012")).toMatchObject({ state: "locked", violations: 3, attempts: 3 });
    expect(row("DEMO-23-0010").score).toBeGreaterThan(row("DEMO-23-0011").score!);
    expect(r.stats).toMatchObject({ expected: 3, completed: 2, locked: 1, needsManual: 0 });
    // the violations log shows when each event happened during the test, not when the demo was built
    const log = await w.repo.list("test_violations", { eq: { test_id: fin.id } });
    expect(log.length).toBe(4);
    for (const v of log) {
      expect(new Date(v.created_at).getTime()).toBeGreaterThanOrEqual(new Date(fin.opens_at!).getTime());
      expect(new Date(v.created_at).getTime()).toBeLessThan(new Date(fin.closes_at!).getTime());
    }
  });

  it("lets the demo student take the open Cyber law test end to end (with both kazus types)", async () => {
    const w = await world();
    const deps: EngineDeps = { sys: w.repo };
    const cyber = await byTitle(w, "Kiberhuquq");
    const listed = (await listTestsForStudent(w.student1, deps)).find((x) => x.test.id === cyber.id)!;
    expect(listed.state).toBe("open");
    const ov = await openTest(w.student1, deps, cyber.id);
    expect(ov).toMatchObject({ canStart: true, windowState: "open", locked: false });
    expect(ov.test.questionCount).toBe(6); // 3 topics × 2
    const s = await startAttempt(w.student1, deps, cyber.id, { agreed: true });
    let step = s.step;
    const seen: string[] = [];
    while (step.kind === "question") {
      const q = step.question;
      seen.push(q.type);
      step = await answerQuestion(w.student1, deps, s.attemptId, s.nonce, q.position, q.type === "case_open" ? { text: "Fictional written answer." } : { choices: [0] });
    }
    expect(seen).toContain("case");
    expect(seen).toContain("case_open");
    expect(step.kind === "finished" && step.status).toBe("submitted");
    const results = await getTestResults(w.lecturer, cyber.id);
    expect(results.rows.find((x) => x.student.id === w.student1.user.student_id)).toMatchObject({ state: "completed", needsManual: true });
  });

  it("shows the upcoming English test to its group only and keeps it closed until it opens", async () => {
    const w = await world();
    const deps: EngineDeps = { sys: w.repo };
    const admin = await byTitle(w, "Administrative law");
    expect((await listTestsForStudent(w.student2, deps)).find((x) => x.test.id === admin.id)?.state).toBe("upcoming");
    await expect(startAttempt(w.student2, deps, admin.id, { agreed: true })).rejects.toSatisfy((e: unknown) => (e as AppError).messageKey === "tests.notOpen");
    await expect(openTest(w.student1, deps, admin.id)).rejects.toSatisfy((e: unknown) => (e as AppError).code === "not_found");
  });

  it("shows the 3-week plan for the seeded semester", async () => {
    const w = await world();
    const plan = await getMiniTestPlan(w.lecturer);
    expect(plan.term?.name).toMatch(/demo/);
    expect(plan.summary).toMatchObject({ done: 3, missing: 0 });
    expect(plan.summary.due).toBe(plan.rows.length - 3);
  });
});

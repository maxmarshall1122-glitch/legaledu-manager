"use server";

import { act } from "./_act";
import {
  allowRetake,
  createTest,
  deleteQuestion,
  deleteTest,
  duplicateTest,
  gradeOpenAnswer,
  importQuestions,
  saveQuestion,
  setResultsReleased,
  setTestStatus,
  unlockStudent,
  updateTest,
} from "@/lib/tests/manage";
import { planMiniTests, saveTerm } from "@/lib/tests/plan";
import type { QuestionInput, TermInput, TestSettingsInput } from "@/lib/tests/schemas";
import { TEST_STATUSES, type TestStatus } from "@/lib/types";
import { invalid } from "@/lib/errors";

const R = (id?: string) => ["/tests", "/tests/plan", "/dashboard", ...(id ? [`/tests/${id}`] : [])];

export async function createTestAction(values: TestSettingsInput) {
  return act(async (ctx) => (await createTest(ctx, values)).id, { revalidate: R(), message: "tests.created" });
}

export async function updateTestAction(id: string, values: TestSettingsInput) {
  return act(async (ctx) => (await updateTest(ctx, id, values)).id, { revalidate: R(id), message: "common.saved" });
}

export async function setTestStatusAction(id: string, status: string) {
  return act(
    async (ctx) => {
      if (!(TEST_STATUSES as readonly string[]).includes(status)) throw invalid("validation.invalidSelection");
      await setTestStatus(ctx, id, status as TestStatus);
    },
    { revalidate: R(id), message: "common.saved" },
  );
}

export async function deleteTestAction(id: string) {
  return act((ctx) => deleteTest(ctx, id), { revalidate: R(), message: "tests.deleted" });
}

export async function duplicateTestAction(id: string) {
  return act(async (ctx) => (await duplicateTest(ctx, id)).id, { revalidate: R(), message: "tests.duplicated" });
}

export async function saveQuestionAction(testId: string, questionId: string | null, values: QuestionInput) {
  return act(async (ctx) => (await saveQuestion(ctx, testId, questionId, values)).id, { revalidate: R(testId), message: "common.saved" });
}

export async function deleteQuestionAction(testId: string, questionId: string) {
  return act((ctx) => deleteQuestion(ctx, questionId), { revalidate: R(testId), message: "tests.questionDeleted" });
}

export async function importQuestionsAction(testId: string, json: string, mode: string) {
  return act(
    (ctx) => {
      if (typeof json !== "string" || json.length > 5_000_000) throw invalid("tests.importTooMany");
      return importQuestions(ctx, testId, json, mode === "replace" ? "replace" : "append");
    },
    { revalidate: R(testId) },
  );
}

export async function setResultsReleasedAction(testId: string, released: boolean) {
  return act((ctx) => setResultsReleased(ctx, testId, released === true), {
    revalidate: R(testId),
    message: released ? "tests.resultsReleased" : "tests.resultsHidden",
  });
}

export async function unlockStudentAction(testId: string, studentId: string) {
  return act((ctx) => unlockStudent(ctx, testId, studentId), { revalidate: R(testId), message: "tests.unlocked" });
}

export async function forgiveViolationsAction(testId: string, studentId: string) {
  return act((ctx) => unlockStudent(ctx, testId, studentId), { revalidate: R(testId), message: "tests.violationsForgiven" });
}

export async function allowRetakeAction(testId: string, studentId: string) {
  return act((ctx) => allowRetake(ctx, testId, studentId), { revalidate: R(testId), message: "tests.retakeAllowed" });
}

export async function gradeOpenAnswerAction(testId: string, itemId: string, points: number | string, comment: string | null) {
  return act(async (ctx) => (await gradeOpenAnswer(ctx, itemId, points, comment)).id, { revalidate: [...R(testId), "/tests/attempts"], message: "common.saved" });
}

export async function saveTermAction(id: string | null, values: TermInput) {
  return act(async (ctx) => (await saveTerm(ctx, id, values)).id, { revalidate: R(), message: "common.saved" });
}

export async function planMiniTestsAction(subjectId: string, groupIds: string[]) {
  return act((ctx) => planMiniTests(ctx, subjectId, Array.isArray(groupIds) ? groupIds.filter((g) => typeof g === "string").slice(0, 200) : []), {
    revalidate: R(),
  });
}

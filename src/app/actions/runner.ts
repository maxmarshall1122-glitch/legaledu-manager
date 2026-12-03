"use server";

import { headers } from "next/headers";
import { requireActionCtx } from "@/lib/auth/server";
import { getSystemRepo } from "@/lib/backend";
import { AppError, invalid, toActionError, type ActionResult } from "@/lib/errors";
import type { Ctx } from "@/lib/services/core";
import {
  answerQuestion,
  currentStep,
  finishAttempt,
  openTest,
  reportViolation,
  startAttempt,
  type EngineDeps,
  type StepResult,
  type TestOverview,
  type ViolationOutcome,
} from "@/lib/tests/engine";

/**
 * Student test-runner actions. They deliberately do NOT revalidate any page:
 * re-rendering the runner page must never have side effects on a running attempt.
 * Every argument comes from the browser and is validated here and in the engine.
 */
async function engine<T>(fn: (ctx: Ctx, d: EngineDeps) => Promise<T>): Promise<ActionResult<T>> {
  try {
    const ctx = await requireActionCtx();
    const sys = await getSystemRepo();
    if (!sys) throw new AppError("forbidden", "tests.notConfigured");
    return { ok: true, data: await fn(ctx, { sys }) };
  } catch (e) {
    return toActionError(e);
  }
}

const str = (v: unknown, max: number): string => {
  if (typeof v !== "string" || v.length === 0 || v.length > max) throw invalid("validation.invalidSelection");
  return v;
};

export async function openTestAction(testId: unknown): Promise<ActionResult<TestOverview>> {
  return engine((ctx, d) => openTest(ctx, d, str(testId, 64)));
}

export async function startAttemptAction(testId: unknown, agreed: unknown): Promise<ActionResult<{ attemptId: string; nonce: string; step: StepResult }>> {
  return engine(async (ctx, d) => {
    const h = await headers();
    const ip = h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || null;
    return startAttempt(ctx, d, str(testId, 64), { agreed: agreed === true, ip, userAgent: h.get("user-agent") });
  });
}

export async function currentStepAction(attemptId: unknown, nonce: unknown): Promise<ActionResult<StepResult>> {
  return engine((ctx, d) => currentStep(ctx, d, str(attemptId, 64), str(nonce, 128)));
}

export async function answerAction(attemptId: unknown, nonce: unknown, position: unknown, answer: unknown): Promise<ActionResult<StepResult>> {
  return engine((ctx, d) => {
    if (typeof position !== "number" || !Number.isInteger(position) || position < 0) throw invalid("validation.invalidSelection");
    const a = (answer && typeof answer === "object" ? answer : {}) as { choices?: unknown; text?: unknown };
    const choices = Array.isArray(a.choices) ? a.choices.slice(0, 8).filter((x): x is number => typeof x === "number" && Number.isInteger(x)) : [];
    const text = typeof a.text === "string" ? a.text.slice(0, 20000) : null;
    return answerQuestion(ctx, d, str(attemptId, 64), str(nonce, 128), position, { choices, text });
  });
}

export async function finishAttemptAction(attemptId: unknown, nonce: unknown): Promise<ActionResult<StepResult>> {
  return engine((ctx, d) => finishAttempt(ctx, d, str(attemptId, 64), str(nonce, 128)));
}

export async function reportViolationAction(attemptId: unknown, nonce: unknown, kind: unknown, details: unknown): Promise<ActionResult<ViolationOutcome>> {
  return engine((ctx, d) =>
    reportViolation(ctx, d, str(attemptId, 64), str(nonce, 128), str(kind, 40), typeof details === "string" ? details.slice(0, 500) : null),
  );
}

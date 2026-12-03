import { z } from "zod";
import { QUESTION_TYPES, type QuestionType } from "@/lib/types";
import { DEFAULT_TIME_LIMITS } from "./rules";

const R = "validation.required";
const id = z.guid({ error: "validation.invalidSelection" });
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "validation.tooLong")
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);
const isoDateTime = z
  .string()
  .trim()
  .refine((v) => v === "" || !Number.isNaN(Date.parse(v)), "validation.invalidDate")
  .transform((v) => (v === "" ? null : new Date(v).toISOString()))
  .nullable()
  .optional()
  .transform((v) => v ?? null);
const int = (min: number, max: number) =>
  z.coerce.number({ error: "validation.invalidNumber" }).refine((v) => Number.isInteger(v) && v >= min && v <= max, "validation.invalidNumber");

export const timeLimitsSchema = z.object({
  single: int(10, 3600).default(DEFAULT_TIME_LIMITS.single),
  multiple: int(10, 3600).default(DEFAULT_TIME_LIMITS.multiple),
  true_false: int(10, 3600).default(DEFAULT_TIME_LIMITS.true_false),
  case: int(10, 3600).default(DEFAULT_TIME_LIMITS.case),
  case_open: int(30, 7200).default(DEFAULT_TIME_LIMITS.case_open),
});

export const testSettingsSchema = z
  .object({
    title: z.string().trim().min(1, R).max(200, "validation.tooLong"),
    subject_id: id,
    group_ids: z.array(id).max(200).default([]),
    description: optionalText(5000),
    language: z.enum(["uz", "en"], { error: "validation.invalidSelection" }),
    opens_at: isoDateTime,
    closes_at: isoDateTime,
    per_topic: z
      .union([z.literal(""), z.null(), int(1, 200)])
      .optional()
      .transform((v) => (v === "" || v === undefined ? null : v)),
    max_score: z.coerce.number({ error: "validation.invalidNumber" }).refine((v) => v > 0 && v <= 1000, "validation.positive"),
    time_limits: timeLimitsSchema,
    max_violations: int(1, 20),
    lens_mode: z.boolean().default(true),
    require_fullscreen: z.boolean().default(true),
    show_score_immediately: z.boolean().default(true),
  })
  .refine((t) => !t.opens_at || !t.closes_at || t.closes_at > t.opens_at, { path: ["closes_at"], message: "validation.deadlineBeforeIssue" });
export type TestSettingsInput = z.input<typeof testSettingsSchema>;
export type TestSettings = z.output<typeof testSettingsSchema>;

export const questionSchema = z
  .object({
    topic: z.string().trim().min(1, R).max(200, "validation.tooLong"),
    type: z.enum(QUESTION_TYPES, { error: "validation.invalidSelection" }),
    case_text: optionalText(8000),
    prompt: z.string().trim().min(1, R).max(4000, "validation.tooLong"),
    options: z.array(z.string().trim().max(1000, "validation.tooLong")).max(8).default([]),
    correct: z.array(z.number().int().min(0).max(7)).max(8).default([]),
    points: z.coerce.number({ error: "validation.invalidNumber" }).refine((v) => v > 0 && v <= 100, "validation.positive"),
    seconds: z
      .union([z.literal(""), z.null(), int(10, 7200)])
      .optional()
      .transform((v) => (v === "" || v === undefined ? null : v)),
  })
  .superRefine((q, ctx) => {
    const issue = questionShapeIssue(q.type, q.options, q.correct, q.case_text);
    if (issue) ctx.addIssue({ code: "custom", path: [issue.path], message: issue.message });
  });
export type QuestionInput = z.input<typeof questionSchema>;
export type QuestionData = z.output<typeof questionSchema>;

/** Shape rules shared by the editor and the JSON import. */
export function questionShapeIssue(
  type: QuestionType,
  options: string[],
  correct: number[],
  caseText: string | null,
): { path: string; message: string } | null {
  if (type === "case_open") {
    if (!caseText) return { path: "case_text", message: "tests.caseTextRequired" };
    return null;
  }
  if (type === "case" && !caseText) return { path: "case_text", message: "tests.caseTextRequired" };
  const filled = options.filter((o) => o.trim() !== "");
  if (filled.length !== options.length || options.length < 2) return { path: "options", message: "tests.optionsRequired" };
  if (type === "true_false" && options.length !== 2) return { path: "options", message: "tests.trueFalseTwoOptions" };
  if (correct.length === 0 || correct.some((i) => i >= options.length) || new Set(correct).size !== correct.length) {
    return { path: "correct", message: "tests.correctRequired" };
  }
  if (type !== "multiple" && correct.length !== 1) return { path: "correct", message: "tests.singleCorrect" };
  return null;
}

export const termSchema = z
  .object({
    name: z.string().trim().min(1, R).max(120, "validation.tooLong"),
    starts_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "validation.invalidDate"),
    ends_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "validation.invalidDate"),
  })
  .refine((t) => t.ends_on > t.starts_on, { path: ["ends_on"], message: "validation.deadlineBeforeIssue" });
export type TermInput = z.input<typeof termSchema>;

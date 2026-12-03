import type { QuestionType, TimeLimits } from "@/lib/types";

/** Mini-tests are scored out of 40 points. */
export const MINI_TEST_MAX_SCORE = 40;
/** At least one mini-test per subject and group in every 3-week window. */
export const MINI_TEST_INTERVAL_DAYS = 21;
/** A remainder shorter than this at the end of the term joins the last window instead of becoming a window of its own. */
export const MIN_LAST_WINDOW_DAYS = 7;

/** Seconds per question by type (same defaults as the original HTML test). */
export const DEFAULT_TIME_LIMITS: TimeLimits = {
  single: 60,
  multiple: 90,
  true_false: 45,
  case: 120,
  case_open: 600,
};

/** Default weights: multiple-answer and case questions are worth more. */
export const DEFAULT_POINTS: Record<QuestionType, number> = {
  single: 1,
  multiple: 2,
  true_false: 1,
  case: 2,
  case_open: 5,
};

export const CHOICE_TYPES: QuestionType[] = ["single", "multiple", "true_false", "case"];
export const isChoice = (t: QuestionType) => CHOICE_TYPES.includes(t);

/** Answers accepted up to this long after a question's time runs out (network latency). */
export const ANSWER_GRACE_MS = 3000;

/** National 5-point scale used for mini-tests (86 / 71 / 56 % thresholds). */
export function gradeFromPercent(pct: number | null): 2 | 3 | 4 | 5 | null {
  if (pct === null || !Number.isFinite(pct)) return null;
  if (pct >= 86) return 5;
  if (pct >= 71) return 4;
  if (pct >= 56) return 3;
  return 2;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

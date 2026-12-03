import type { QuestionType, TestQuestion } from "@/lib/types";
import { DEFAULT_POINTS } from "./rules";
import { questionSchema, type QuestionData } from "./schemas";

/**
 * Question-bank import. Accepts:
 *  - the compact format of the original HTML test:
 *      { "topics": {"7": "Byudjet jarayoni"}, "questions": [{ "t": 7, "y": "s"|"m"|"tf"|"c", "q": "...", "o": [...], "a": [0], "c": "case text" }] }
 *    (or just the questions array);
 *  - this application's own export format (topic, type, prompt, options, correct, points, ...).
 */
const TYPE_ALIASES: Record<string, QuestionType> = {
  s: "single",
  single: "single",
  m: "multiple",
  multiple: "multiple",
  tf: "true_false",
  true_false: "true_false",
  c: "case",
  case: "case",
  co: "case_open",
  open: "case_open",
  case_open: "case_open",
};

export interface ImportResult {
  questions: QuestionData[];
  errors: { index: number; message: string }[];
}

export const MAX_IMPORT_QUESTIONS = 1000;

function topicLabel(raw: unknown, topics: Record<string, string>): string {
  const key = String(raw ?? "").trim();
  if (!key) return "";
  if (topics[key]) return /^\d+$/.test(key) ? `${key}-mavzu. ${topics[key]}` : topics[key];
  return /^\d+$/.test(key) ? `${key}-mavzu` : key;
}

export function parseQuestionBank(json: string): ImportResult {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { questions: [], errors: [{ index: -1, message: "tests.importInvalidJson" }] };
  }
  const root = (Array.isArray(data) ? { questions: data } : data) as { topics?: unknown; questions?: unknown };
  if (!root || !Array.isArray(root.questions)) return { questions: [], errors: [{ index: -1, message: "tests.importInvalidJson" }] };
  if (root.questions.length > MAX_IMPORT_QUESTIONS) return { questions: [], errors: [{ index: -1, message: "tests.importTooMany" }] };
  const topics: Record<string, string> = {};
  if (root.topics && typeof root.topics === "object") {
    for (const [k, v] of Object.entries(root.topics as Record<string, unknown>)) if (typeof v === "string") topics[k] = v;
  }

  const out: ImportResult = { questions: [], errors: [] };
  root.questions.forEach((raw, index) => {
    if (!raw || typeof raw !== "object") return out.errors.push({ index, message: "tests.importInvalidQuestion" });
    const q = raw as Record<string, unknown>;
    const type = TYPE_ALIASES[String(q.type ?? q.y ?? "").toLowerCase()];
    if (!type) return out.errors.push({ index, message: "tests.importUnknownType" });
    const candidate = {
      topic: topicLabel(q.topic ?? q.t, topics),
      type,
      case_text: (q.case_text ?? q.c ?? "") as string,
      prompt: (q.prompt ?? q.q ?? "") as string,
      options: Array.isArray(q.options ?? q.o) ? ((q.options ?? q.o) as unknown[]).map(String) : [],
      correct: Array.isArray(q.correct ?? q.a) ? ((q.correct ?? q.a) as unknown[]).map(Number) : [],
      points: (q.points ?? q.p ?? DEFAULT_POINTS[type]) as number,
      seconds: (q.seconds ?? null) as number | null,
    };
    if (type === "case_open") {
      candidate.options = [];
      candidate.correct = [];
    }
    const parsed = questionSchema.safeParse(candidate);
    if (!parsed.success) return out.errors.push({ index, message: parsed.error.issues[0]?.message ?? "tests.importInvalidQuestion" });
    out.questions.push(parsed.data);
  });
  return out;
}

/** Export in this application's own format (re-importable). Contains answer keys: staff only. */
export function exportQuestionBank(questions: TestQuestion[]): string {
  return JSON.stringify(
    {
      format: "legaledu-question-bank/v1",
      questions: questions.map(({ topic, type, case_text, prompt, options, correct, points, seconds }) => ({
        topic,
        type,
        case_text,
        prompt,
        options,
        correct,
        points,
        seconds,
      })),
    },
    null,
    2,
  );
}

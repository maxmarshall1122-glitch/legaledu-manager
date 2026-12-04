import { z } from "zod";
import { AppError, invalid } from "@/lib/errors";
import { buildAssistantSystemPrompt, redactPersonalData, type AssistantMode } from "@/lib/ai/assistant-prompt";
import { AiError, type AiChat } from "@/lib/ai/providers";
import type { Repo } from "@/lib/db/repo";
import { rateLimit } from "@/lib/rate-limit";
import { isStaff, type Ctx } from "./core";

export const ASSISTANT_MAX_MESSAGE = 4000;
/** Older turns are dropped (not sent) once the conversation grows past these limits. */
export const ASSISTANT_MAX_TURNS = 16;
export const ASSISTANT_MAX_CHARS = 24000;
export const ASSISTANT_PER_MINUTE = 6;

export interface AssistantDeps {
  getProvider: () => AiChat | null;
  /** Privileged reader used only to check whether a student is in a running mini-test. */
  sys: Repo | null;
  studentsEnabled: boolean;
  dailyLimit: number;
  now?: Date;
}

export interface AssistantStatus {
  mode: AssistantMode;
  configured: boolean;
  /** Why the chat cannot be used right now, if it cannot. */
  blocked: null | "notConfigured" | "disabledForStudents" | "activeTest";
  provider: string | null;
  model: string | null;
}

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(ASSISTANT_MAX_MESSAGE),
});
const historySchema = z.array(messageSchema).min(1).max(60);
export type AssistantMessage = z.infer<typeof messageSchema>;

async function inRunningTest(ctx: Ctx, sys: Repo | null, now: Date): Promise<boolean> {
  const studentId = ctx.user.student_id;
  // Without the privileged reader the mini-test engine cannot run at all, so nothing can be in progress.
  if (!studentId || !sys) return false;
  const attempts = await sys.list("test_attempts", { eq: { student_id: studentId, status: "in_progress" } });
  return attempts.some((a) => new Date(a.deadline_at).getTime() > now.getTime());
}

export async function assistantStatus(ctx: Ctx, deps: AssistantDeps): Promise<AssistantStatus> {
  const mode: AssistantMode = isStaff(ctx.user) ? "staff" : "student";
  const provider = deps.getProvider();
  const base = { mode, configured: Boolean(provider), provider: null, model: null };
  if (mode === "student" && !deps.studentsEnabled) return { ...base, blocked: "disabledForStudents" };
  if (!provider) return { ...base, blocked: "notConfigured" };
  // Staff see which provider and model answer; students only need to know it works.
  const shown = mode === "staff" ? { provider: provider.id === "anthropic" ? "Anthropic Claude" : "Google Gemini", model: provider.model } : {};
  if (mode === "student" && (await inRunningTest(ctx, deps.sys, deps.now ?? new Date()))) return { ...base, ...shown, blocked: "activeTest" };
  return { ...base, ...shown, blocked: null };
}

/**
 * Keeps the newest turns that fit the limits. The result always starts and
 * ends with a user message and alternates roles, as the providers require.
 */
export function trimConversation(messages: AssistantMessage[]): AssistantMessage[] {
  let out = messages.slice(-ASSISTANT_MAX_TURNS);
  const size = (m: AssistantMessage[]) => m.reduce((n, x) => n + x.content.length, 0);
  while (out.length > 1 && size(out) > ASSISTANT_MAX_CHARS) out = out.slice(1);
  while (out.length > 0 && out[0].role !== "user") out = out.slice(1);
  return out;
}

/**
 * Sends one question to the configured provider. Nothing is stored: the
 * conversation lives in the browser tab, and only the question text (with
 * common personal identifiers removed) is sent; never the person's name,
 * email, student ID or any platform data.
 */
export async function askAssistant(ctx: Ctx, input: unknown, deps: AssistantDeps): Promise<{ reply: string; model: string }> {
  const status = await assistantStatus(ctx, deps);
  if (status.blocked === "disabledForStudents") throw new AppError("forbidden", "assistant.disabledForStudents");
  if (status.blocked === "notConfigured") throw invalid("assistant.notConfigured");
  if (status.blocked === "activeTest") throw new AppError("forbidden", "assistant.blockedDuringTest");
  const provider = deps.getProvider()!;

  const parsed = historySchema.safeParse(input);
  if (!parsed.success) {
    const tooLong = parsed.error.issues.some((i) => i.code === "too_big" && i.path.length > 1);
    throw invalid(tooLong ? `assistant.tooLong|${JSON.stringify({ n: ASSISTANT_MAX_MESSAGE })}` : "assistant.invalid");
  }
  const history = parsed.data;
  for (let i = 0; i < history.length; i++) {
    if (history[i].role !== (i % 2 === 0 ? "user" : "assistant")) throw invalid("assistant.invalid");
  }
  if (history[history.length - 1].role !== "user") throw invalid("assistant.invalid");

  if (!rateLimit(`assistant:${ctx.user.id}`, ASSISTANT_PER_MINUTE, 60_000).ok) throw new AppError("rate_limited", "assistant.errors.tooFast");
  if (!rateLimit(`assistant-day:${ctx.user.id}`, deps.dailyLimit, 24 * 60 * 60_000).ok) {
    throw new AppError("rate_limited", `assistant.errors.dailyLimit|${JSON.stringify({ n: deps.dailyLimit })}`);
  }

  const messages = trimConversation(history).map((m) => ({ role: m.role, content: redactPersonalData(m.content) }));
  try {
    const res = await provider.chat({ system: buildAssistantSystemPrompt(status.mode, ctx.locale), messages });
    return { reply: res.text, model: res.model };
  } catch (e) {
    const kind = e instanceof AiError ? e.kind : "generic";
    const key = kind === "timeout" || kind === "rateLimited" || kind === "auth" || kind === "refused" || kind === "noText" ? kind : "generic";
    throw new AppError(kind === "rateLimited" ? "rate_limited" : "validation", `assistant.errors.${key}`);
  }
}

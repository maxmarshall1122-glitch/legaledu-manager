"use server";

import { getChatProvider } from "@/lib/ai/providers";
import { getSystemRepo } from "@/lib/backend";
import { aiConfig } from "@/lib/config";
import { askAssistant, type AssistantMessage } from "@/lib/services/assistant";
import { act } from "./_act";

/** Runs on the server only: API keys never reach the browser, and nothing is saved. */
export async function askAssistantAction(messages: AssistantMessage[]) {
  return act(
    async (ctx) => {
      const c = aiConfig().assistant;
      return askAssistant(ctx, messages, { getProvider: getChatProvider, sys: await getSystemRepo(), studentsEnabled: c.studentsEnabled, dailyLimit: c.dailyLimitPerUser });
    },
    { revalidate: [] },
  );
}

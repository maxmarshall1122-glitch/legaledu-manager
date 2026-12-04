import { ShieldCheck } from "lucide-react";
import { AssistantChat } from "@/components/assistant-chat";
import { Alert, PageHeader } from "@/components/ui";
import { getChatProvider } from "@/lib/ai/providers";
import { requirePageCtx } from "@/lib/auth/server";
import { getSystemRepo } from "@/lib/backend";
import { aiConfig } from "@/lib/config";
import { titled } from "@/lib/page-meta";
import { assistantStatus } from "@/lib/services/assistant";
import { makeT } from "@/i18n";

export const generateMetadata = titled("assistant.title");

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const ctx = await requirePageCtx();
  const t = makeT(ctx.locale);
  const c = aiConfig().assistant;
  const status = await assistantStatus(ctx, { getProvider: getChatProvider, sys: await getSystemRepo(), studentsEnabled: c.studentsEnabled, dailyLimit: c.dailyLimitPerUser });
  const staff = status.mode === "staff";
  const q = (await searchParams).q;
  const prefill = typeof q === "string" ? q.slice(0, 1500) : undefined;

  const blockedMessage =
    status.blocked === "notConfigured"
      ? t(staff ? "assistant.notConfiguredStaff" : "assistant.notConfiguredStudent")
      : status.blocked === "disabledForStudents"
        ? t("assistant.disabledForStudents")
        : status.blocked === "activeTest"
          ? t("assistant.blockedDuringTest")
          : null;

  return (
    <>
      <PageHeader title={t("assistant.title")} description={t(staff ? "assistant.subtitleStaff" : "assistant.subtitleStudent")} />
      {blockedMessage && (
        <Alert tone={status.blocked === "activeTest" ? "warning" : "info"} className="mb-4">
          {blockedMessage}
        </Alert>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <AssistantChat mode={status.mode} disabled={status.blocked !== null} prefill={prefill} />
        <aside className="space-y-4 text-sm text-muted">
          <div className="chamfer-sm border border-border bg-surface p-4">
            <p className="mb-2 inline-flex items-center gap-2 font-medium text-foreground">
              <ShieldCheck className="size-4" aria-hidden />
              {t("assistant.privacyTitle")}
            </p>
            <p>{t("assistant.privacy")}</p>
          </div>
          {!staff && <p className="chamfer-sm border border-border bg-surface p-4">{t("assistant.integrity")}</p>}
          <p className="px-1">{t("assistant.caveat")}</p>
          {staff && status.provider && status.model && <p className="px-1 font-mono text-xs">{t("assistant.providerLine", { provider: status.provider, model: status.model })}</p>}
        </aside>
      </div>
    </>
  );
}

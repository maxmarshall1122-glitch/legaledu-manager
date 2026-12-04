import { Bot } from "lucide-react";
import { AutoRefresh, StudentDebateView } from "@/components/debates";
import { Badge, Card, CardBody, LinkButton, PageHeader } from "@/components/ui";
import { requirePageCtx } from "@/lib/auth/server";
import { getSystemRepo } from "@/lib/backend";
import { aiConfig } from "@/lib/config";
import { subjectName } from "@/lib/services/core";
import { DEBATE_TONE, getDebateBoard } from "@/lib/services/debates";
import { makeT } from "@/i18n";
import { orNotFound, titled } from "@/lib/page-meta";

export const generateMetadata = titled("debates.myTitle");

export default async function MyDebatePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePageCtx(["student"]);
  const t = makeT(ctx.locale);
  const L = ctx.locale;
  const { id } = await params;
  const board = await orNotFound(getDebateBoard(ctx, id, await getSystemRepo()));
  const d = board.debate;
  return (
    <>
      {(d.status === "open" || d.status === "voting") && <AutoRefresh seconds={10} />}
      <PageHeader
        title={d.motion}
        description={[d.code, subjectName(board.subject, L)].filter(Boolean).join(" · ")}
        back={{ href: "/my/debates", label: t("debates.myTitle") }}
        actions={<Badge tone={DEBATE_TONE[d.status]}>{t(`debates.status.${d.status}`)}</Badge>}
      />
      <p className="mb-6 text-sm text-muted">{t(`debates.statusHint.${d.status}`)}</p>
      {d.description && (
        <Card className="mb-6">
          <CardBody>
            <p className="whitespace-pre-line text-sm" lang={d.language}>
              {d.description}
            </p>
          </CardBody>
        </Card>
      )}
      <StudentDebateView board={board} />
      {d.status !== "closed" && aiConfig().assistant.studentsEnabled && (
        <p className="mt-6">
          <LinkButton href={`/assistant?q=${encodeURIComponent(t("assistant.preparePrompt", { motion: d.motion }))}`} variant="outline" size="sm">
            <Bot className="size-4" aria-hidden />
            {t("assistant.prepare")}
          </LinkButton>
        </p>
      )}
    </>
  );
}

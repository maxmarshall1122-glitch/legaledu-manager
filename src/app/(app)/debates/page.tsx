import Link from "next/link";
import { Bot, Swords } from "lucide-react";
import { NewDebateButton } from "@/components/debates";
import { Badge, Card, EmptyState, LinkButton, PageHeader, Table, Td, Th } from "@/components/ui";
import { requirePageCtx } from "@/lib/auth/server";
import { formatDate } from "@/lib/format";
import { DEBATE_TONE, listDebates } from "@/lib/services/debates";
import { listGroups } from "@/lib/services/groups";
import { listSubjects } from "@/lib/services/subjects";
import { makeT } from "@/i18n";
import { titled } from "@/lib/page-meta";

export const generateMetadata = titled("debates.title");

export default async function DebatesPage() {
  const ctx = await requirePageCtx(["admin", "lecturer"]);
  const t = makeT(ctx.locale);
  const L = ctx.locale;
  const [rows, subjects, groups] = await Promise.all([listDebates(ctx), listSubjects(ctx), listGroups(ctx)]);
  return (
    <>
      <PageHeader title={t("debates.title")} description={t("debates.subtitle")} actions={
          <>
            <LinkButton href={`/assistant?q=${encodeURIComponent(t("assistant.staffExamples.motions.prompt"))}`} variant="outline">
              <Bot className="size-4" aria-hidden />
              {t("assistant.motionIdeas")}
            </LinkButton>
            <NewDebateButton subjects={subjects} groups={groups} />
          </>
        }
      />
      <Card>
        {rows.length === 0 ? (
          <EmptyState icon={<Swords className="h-10 w-10" />} title={t("debates.empty")} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t("debates.code")}</Th>
                <Th>{t("debates.motion")}</Th>
                <Th>{t("debates.groups")}</Th>
                <Th>{t("common.status")}</Th>
                <Th className="text-right">{t("debates.participants")}</Th>
                <Th className="text-right">{t("debates.arguments")}</Th>
                <Th className="text-right">{t("debates.votes")}</Th>
                <Th>{t("common.createdAt")}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.debate.id}>
                  <Td className="font-mono text-xs">{r.debate.code}</Td>
                  <Td className="max-w-md">
                    <Link href={`/debates/${r.debate.id}`} className="font-medium text-primary hover:underline" lang={r.debate.language}>
                      {r.debate.motion}
                    </Link>
                  </Td>
                  <Td className="text-sm">{r.groups.join(", ")}</Td>
                  <Td>
                    <Badge tone={DEBATE_TONE[r.debate.status]}>{t(`debates.status.${r.debate.status}`)}</Badge>
                  </Td>
                  <Td className="text-right tabular-nums">{r.participants}</Td>
                  <Td className="text-right tabular-nums">{r.arguments}</Td>
                  <Td className="text-right tabular-nums">{r.votes}</Td>
                  <Td className="whitespace-nowrap text-sm">{formatDate(r.debate.created_at, L, true)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}

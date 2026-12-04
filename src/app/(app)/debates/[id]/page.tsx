import { MonitorPlay } from "lucide-react";
import { AssignSidesButtons, AutoRefresh, DebateColumns, DebateControls, VoteBar } from "@/components/debates";
import { Badge, Card, CardBody, CardHeader, LinkButton, PageHeader } from "@/components/ui";
import { requirePageCtx } from "@/lib/auth/server";
import { subjectName } from "@/lib/services/core";
import { DEBATE_TONE, getDebateBoard } from "@/lib/services/debates";
import { listGroups } from "@/lib/services/groups";
import { listSubjects } from "@/lib/services/subjects";
import { makeT } from "@/i18n";
import { orNotFound, titled } from "@/lib/page-meta";

export const generateMetadata = titled("debates.title");

export default async function DebatePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePageCtx(["admin", "lecturer"]);
  const t = makeT(ctx.locale);
  const L = ctx.locale;
  const { id } = await params;
  const board = await orNotFound(getDebateBoard(ctx, id, null));
  const [subjects, groups, links] = await Promise.all([listSubjects(ctx), listGroups(ctx), ctx.repo.list("debate_groups", { eq: { debate_id: id } })]);
  const d = board.debate;
  const label = (side: "pro" | "con") => (side === "pro" ? d.pro_label || t("debates.pro") : d.con_label || t("debates.con"));
  return (
    <>
      {(d.status === "open" || d.status === "voting") && <AutoRefresh seconds={8} />}
      <PageHeader
        title={d.motion}
        description={[d.code, subjectName(board.subject, L), board.groups.join(", ")].filter(Boolean).join(" · ")}
        back={{ href: "/debates", label: t("debates.title") }}
        actions={
          <>
            <Badge tone={DEBATE_TONE[d.status]}>{t(`debates.status.${d.status}`)}</Badge>
            <DebateControls debate={d} subjects={subjects} groups={groups} groupIds={links.map((l) => l.group_id)} />
            <LinkButton href={`/debates/${d.id}/live`} variant="outline" size="sm">
              <MonitorPlay className="h-4 w-4" aria-hidden="true" />
              {t("debates.live")}
            </LinkButton>
          </>
        }
      />
      <p className="mb-6 text-sm text-muted">{t(`debates.statusHint.${d.status}`)}</p>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          {d.description && (
            <Card>
              <CardBody>
                <p className="whitespace-pre-line text-sm" lang={d.language}>
                  {d.description}
                </p>
              </CardBody>
            </Card>
          )}
          <DebateColumns board={board} mode="staff" />
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title={t("debates.results")} />
            <CardBody>
              <VoteBar board={board} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={t("debates.roster")} actions={<AssignSidesButtons id={d.id} disabled={d.status === "closed"} />} className="flex-wrap" />
            <CardBody className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {board.roster.length === 0 ? (
                <p className="text-sm text-muted">{t("debates.rosterEmpty")}</p>
              ) : (
                (["pro", "con"] as const).map((side) => (
                  <section key={side}>
                    <h3 className="mb-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
                      {label(side)} · {board.roster.filter((r) => r.side === side).length}
                    </h3>
                    <ul className="space-y-1 text-sm">
                      {board.roster
                        .filter((r) => r.side === side)
                        .map((r) => (
                          <li key={r.id} className="flex items-baseline justify-between gap-2">
                            <span className="truncate">{r.name}</span>
                            {r.assigned && <span className="shrink-0 font-mono text-[10px] text-muted">{t("debates.assignedByLecturer")}</span>}
                          </li>
                        ))}
                    </ul>
                  </section>
                ))
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}

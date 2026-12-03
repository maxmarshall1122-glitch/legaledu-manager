import Link from "next/link";
import { Card, CardBody, CardHeader, cn, PageHeader, StatCard } from "@/components/ui";
import { requirePageCtx } from "@/lib/auth/server";
import { formatDate } from "@/lib/format";
import { subjectName } from "@/lib/services/core";
import { getMiniTestPlan, type CellState } from "@/lib/tests/plan";
import { MINI_TEST_INTERVAL_DAYS, MINI_TEST_MAX_SCORE } from "@/lib/tests/rules";
import { makeT } from "@/i18n";
import { titled } from "@/lib/page-meta";
import { Planner, TermForm } from "./plan-controls";

export const generateMetadata = titled("plan.title");

const CELL: Record<CellState, string> = {
  done: "bg-success-soft text-success border-success/30",
  planned: "bg-info-soft text-info border-info/30",
  missing: "bg-danger-soft text-danger border-danger/30",
  due: "bg-warning-soft text-warning border-warning/40",
  upcoming: "bg-surface-muted text-muted border-border",
};

export default async function PlanPage() {
  const ctx = await requirePageCtx(["admin", "lecturer"]);
  const t = makeT(ctx.locale);
  const L = ctx.locale;
  const plan = await getMiniTestPlan(ctx);
  const pairs = new Map<string, { subjectId: string; subjectName: string; groups: { id: string; name: string }[] }>();
  for (const r of plan.rows) {
    const p = pairs.get(r.subject.id) ?? { subjectId: r.subject.id, subjectName: subjectName(r.subject, L), groups: [] };
    p.groups.push({ id: r.group.id, name: r.group.name });
    pairs.set(r.subject.id, p);
  }
  return (
    <>
      <PageHeader
        title={t("plan.title")}
        description={t("plan.subtitle", { days: MINI_TEST_INTERVAL_DAYS, max: MINI_TEST_MAX_SCORE })}
        back={{ href: "/tests", label: t("nav.tests") }}
      />
      <Card className="mb-6">
        <CardHeader title={t("plan.term")} description={t("plan.termHint")} />
        <CardBody>
          <TermForm term={plan.term ? { id: plan.term.id, name: plan.term.name, starts_on: plan.term.starts_on, ends_on: plan.term.ends_on } : null} />
        </CardBody>
      </Card>
      {plan.term && (
        <>
          <div className="mb-6 grid grid-cols-3 gap-4">
            <StatCard label={t("plan.state.done")} value={plan.summary.done} />
            <StatCard label={t("plan.state.due")} value={plan.summary.due} />
            <StatCard label={t("plan.state.missing")} value={plan.summary.missing} />
          </div>
          <Card className="mb-6">
            <CardHeader title={t("plan.grid")} description={t("plan.gridHint")} />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-sm">
                <thead>
                  <tr>
                    <th scope="col" className="border-b border-border bg-surface-muted px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted">
                      {t("plan.subjectGroup")}
                    </th>
                    {plan.windows.map((w) => (
                      <th key={w.index} scope="col" className={cn("border-b border-border bg-surface-muted px-2 py-2 text-center text-xs font-semibold text-muted", w.state === "current" && "text-primary")}>
                        {t("plan.window", { n: w.index + 1 })}
                        <span className="block font-normal">
                          {formatDate(w.start.toISOString(), L)} – {formatDate(new Date(w.end.getTime() - 1).toISOString(), L)}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {plan.rows.map((r) => (
                    <tr key={`${r.subject.id}:${r.group.id}`}>
                      <th scope="row" className="border-b border-border px-4 py-2 text-left font-medium">
                        {subjectName(r.subject, L)}
                        <span className="block text-xs font-normal text-muted">{r.group.name}</span>
                      </th>
                      {r.cells.map((c) => (
                        <td key={c.window} className="border-b border-border px-1.5 py-1.5 text-center align-top">
                          <div className={cn("rounded-md border px-1.5 py-1 text-xs font-medium", CELL[c.state])}>
                            {t(`plan.state.${c.state}`)}
                            {c.tests.map((x) => (
                              <Link key={x.id} href={`/tests/${x.id}`} className="block truncate font-mono text-[11px] underline">
                                {x.code}
                              </Link>
                            ))}
                          </div>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card>
            <CardHeader title={t("plan.planner")} description={t("plan.plannerSubtitle")} />
            <CardBody>
              <Planner pairs={[...pairs.values()]} />
            </CardBody>
          </Card>
        </>
      )}
    </>
  );
}

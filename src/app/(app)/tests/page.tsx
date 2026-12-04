import Link from "next/link";
import { CalendarRange, ClipboardList, FilePlus2 } from "lucide-react";
import { FilterBar, FilterField } from "@/components/list-controls";
import { Alert, Badge, Card, EmptyState, LinkButton, PageHeader, Select, Table, Td, Th } from "@/components/ui";
import { requirePageCtx } from "@/lib/auth/server";
import { testsConfigured } from "@/lib/config";
import { formatDate } from "@/lib/format";
import { subjectName } from "@/lib/services/core";
import { listSubjects } from "@/lib/services/subjects";
import { listTests } from "@/lib/tests/manage";
import { getMiniTestPlan } from "@/lib/tests/plan";
import { TEST_STATUSES } from "@/lib/types";
import { makeT } from "@/i18n";
import { titled } from "@/lib/page-meta";
import { SubjectEmblem } from "@/components/art/subject-art";
import { subjectTheme } from "@/lib/subject-theme";

export const generateMetadata = titled("nav.tests");

const STATUS_TONE = { draft: "neutral", published: "success", closed: "warning", archived: "neutral" } as const;

export default async function TestsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePageCtx(["admin", "lecturer"]);
  const t = makeT(ctx.locale);
  const L = ctx.locale;
  const sp = await searchParams;
  const [rows, subjects, plan] = await Promise.all([listTests(ctx, { subject: sp.subject, status: sp.status }), listSubjects(ctx), getMiniTestPlan(ctx)]);
  return (
    <>
      <PageHeader
        title={t("nav.tests")}
        description={t("tests.subtitle")}
        actions={
          <>
            <LinkButton href="/tests/plan" variant="outline">
              <CalendarRange className="h-4 w-4" aria-hidden="true" />
              {t("plan.title")}
            </LinkButton>
            <LinkButton href="/tests/new">
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              {t("tests.add")}
            </LinkButton>
          </>
        }
      />
      {!testsConfigured() && (
        <Alert tone="warning" className="mb-6">
          {t("tests.notConfigured")}
        </Alert>
      )}
      {!plan.term ? (
        <Alert tone="info" className="mb-6">
          {t("plan.noTermHint")}{" "}
          <Link href="/tests/plan" className="font-medium underline">
            {t("plan.title")}
          </Link>
        </Alert>
      ) : plan.summary.due + plan.summary.missing > 0 ? (
        <Alert tone="warning" className="mb-6">
          {t("plan.attention", { due: plan.summary.due, missing: plan.summary.missing })}{" "}
          <Link href="/tests/plan" className="font-medium underline">
            {t("plan.open")}
          </Link>
        </Alert>
      ) : (
        <Alert tone="success" className="mb-6">
          {t("plan.allGood", { term: plan.term.name })}
        </Alert>
      )}
      <Card>
        <FilterBar t={t} resetHref="/tests">
          <FilterField label={t("assignments.subject")} htmlFor="subject">
            <Select id="subject" name="subject" defaultValue={sp.subject ?? ""}>
              <option value="">{t("common.all")}</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {subjectName(s, L)}
                </option>
              ))}
            </Select>
          </FilterField>
          <FilterField label={t("common.status")} htmlFor="status">
            <Select id="status" name="status" defaultValue={sp.status ?? ""}>
              <option value="">{t("common.all")}</option>
              {TEST_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`testStatus.${s}`)}
                </option>
              ))}
            </Select>
          </FilterField>
        </FilterBar>
        {rows.length === 0 ? (
          <EmptyState icon={<ClipboardList className="h-10 w-10" />} title={t("tests.empty")} description={t("tests.emptyHint")} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t("tests.titleField")}</Th>
                <Th>{t("assignments.targetGroups")}</Th>
                <Th>{t("tests.window")}</Th>
                <Th>{t("tests.questions")}</Th>
                <Th>{t("tests.completedCount")}</Th>
                <Th>{t("tests.violationsCol")}</Th>
                <Th>{t("common.status")}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.test.id} className="hover:bg-surface-muted/60">
                  <Td className="min-w-[16rem]">
                    <div className="flex items-start gap-3">
                      <SubjectEmblem theme={subjectTheme(r.subject)} size={32} className="mt-0.5" />
                      <div className="min-w-0">
                        <Link href={`/tests/${r.test.id}`} className="font-medium text-foreground hover:text-primary">
                          {r.test.title}
                        </Link>
                        <p className="text-xs text-muted">
                          {r.test.code} · {subjectName(r.subject, L)} · {r.test.max_score} {t("runner.points")}
                        </p>
                      </div>
                    </div>
                  </Td>
                  <Td>{r.groups.length ? r.groups.map((g) => g.name).join(", ") : <span className="text-muted">{t("common.none")}</span>}</Td>
                  <Td className="whitespace-nowrap text-sm">
                    {formatDate(r.test.opens_at, L, true)}
                    <p className="text-xs text-muted">{formatDate(r.test.closes_at, L, true)}</p>
                  </Td>
                  <Td className="tabular-nums">{r.questionCount}</Td>
                  <Td className="tabular-nums">
                    {r.completed}/{r.expected}
                  </Td>
                  <Td className={r.violations ? "font-semibold tabular-nums text-danger" : "tabular-nums"}>{r.violations}</Td>
                  <Td>
                    <Badge tone={STATUS_TONE[r.test.status]}>{t(`testStatus.${r.test.status}`)}</Badge>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}

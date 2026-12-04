import Link from "next/link";
import { FolderOpen, Timer } from "lucide-react";
import { Alert, Badge, Card, EmptyState, LinkButton, PageHeader, WORK_STATUS_TONE } from "@/components/ui";
import { getSystemRepo } from "@/lib/backend";
import { listTestsForStudent } from "@/lib/tests/engine";
import { requirePageCtx } from "@/lib/auth/server";
import { daysUntil, formatDate } from "@/lib/format";
import { listAssignmentsForStudent } from "@/lib/services/assignments";
import { subjectName } from "@/lib/services/core";
import { makeT } from "@/i18n";
import { titled } from "@/lib/page-meta";
import { SubjectBanner } from "@/components/art/subject-art";
import { subjectTheme } from "@/lib/subject-theme";
import { QuoteCard } from "@/components/quotes";
import { randomQuoteIndex } from "@/lib/quotes";

export const generateMetadata = titled("portal.title");

export default async function MyAssignmentsPage() {
  const ctx = await requirePageCtx(["student"]);
  const t = makeT(ctx.locale);
  const L = ctx.locale;
  const rows = await listAssignmentsForStudent(ctx);
  const sys = await getSystemRepo();
  const openTests = sys ? (await listTestsForStudent(ctx, { sys })).filter((x) => x.state === "open") : [];
  return (
    <>
      <PageHeader title={t("portal.title")} description={t("portal.subtitle")} />
      {openTests.length > 0 && (
        <Alert tone="warning" className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <Timer className="h-4 w-4 shrink-0" aria-hidden="true" />
            {t("runner.openNow", { n: openTests.length, title: openTests[0].test.title })}
          </span>
          <LinkButton href={openTests.length === 1 ? `/my/tests/${openTests[0].test.id}` : "/my/tests"} size="sm">
            {t("runner.goToTest")}
          </LinkButton>
        </Alert>
      )}
      <QuoteCard start={randomQuoteIndex()} />
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={<FolderOpen className="h-10 w-10" />} title={t("portal.empty")} />
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {rows.map(({ assignment: a, subject, status, submission }) => {
            const days = a.deadline ? daysUntil(a.deadline) : null;
            return (
              <li key={a.id}>
                <Card className="flex h-full overflow-hidden">
                  <SubjectBanner theme={subjectTheme(subject)} compact className="w-20 shrink-0 sm:w-28" />
                  <div className="min-w-0 flex-1 p-5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs text-muted">{subjectName(subject, L)}</p>
                      <Badge tone={WORK_STATUS_TONE[status]}>{t(`workStatus.${status}`)}</Badge>
                    </div>
                    <h2 className="mt-1 font-display text-lg font-semibold leading-snug" lang={a.language}>
                      <Link href={`/my/assignments/${a.id}`} className="hover:text-primary">
                        {a.title}
                      </Link>
                    </h2>
                    <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
                      {t("portal.deadline")}: <span className="font-medium text-foreground">{formatDate(a.deadline, L, true)}</span>
                      {days !== null && !submission && (
                        <Badge tone={days < 0 ? "danger" : days <= 2 ? "warning" : "neutral"}>{days < 0 ? t("common.overdue") : days === 0 ? t("common.dueToday") : t("common.daysLeft", { n: days })}</Badge>
                      )}
                    </p>
                    {status === "revision_required" && submission?.revision_deadline && (
                      <p className="mt-2 text-sm text-warning">{t("portal.revisionRequested", { date: formatDate(submission.revision_deadline, L, true) })}</p>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

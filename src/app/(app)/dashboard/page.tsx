import Link from "next/link";
import {
  AlertCircle,
  CalendarRange,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  FileStack,
  GraduationCap,
  Hourglass,
  NotebookPen,
  Percent,
  RotateCcw,
  Timer,
  Upload,
  UserPlus,
  Users,
} from "lucide-react";
import { SubjectBanner } from "@/components/art/subject-art";
import { ProgressMeter, StatusChart, WorkloadChart } from "@/components/charts";
import { Badge, Card, CardBody, CardHeader, LinkButton, PageHeader, StatCard } from "@/components/ui";
import { requirePageCtx } from "@/lib/auth/server";
import { daysUntil, formatDate, formatNumber } from "@/lib/format";
import { subjectName } from "@/lib/services/core";
import { getDashboard } from "@/lib/services/dashboard";
import { getMiniTestPlan } from "@/lib/tests/plan";
import { MINI_TEST_MAX_SCORE } from "@/lib/tests/rules";
import { subjectTheme } from "@/lib/subject-theme";
import { makeT } from "@/i18n";
import { titled } from "@/lib/page-meta";

export const generateMetadata = titled("nav.dashboard");

export default async function DashboardPage() {
  const ctx = await requirePageCtx(["admin", "lecturer"]);
  const t = makeT(ctx.locale);
  const [d, plan] = await Promise.all([getDashboard(ctx), getMiniTestPlan(ctx)]);
  const L = ctx.locale;
  const planAlert = plan.term ? plan.summary.due + plan.summary.missing : null;

  return (
    <>
      <PageHeader
        title={t("dashboard.title")}
        description={t("dashboard.subtitle")}
        actions={
          <>
            <LinkButton href="/assignments/new">
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              {t("dashboard.newAssignment")}
            </LinkButton>
            <LinkButton href="/students?new=1" variant="outline">
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {t("dashboard.addStudent")}
            </LinkButton>
            <LinkButton href="/submissions?upload=1" variant="outline">
              <Upload className="h-4 w-4" aria-hidden="true" />
              {t("dashboard.uploadSubmission")}
            </LinkButton>
            <LinkButton href="/grading" variant="outline">
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
              {t("dashboard.reviewOutstanding")}
            </LinkButton>
            <LinkButton href="/tests/new" variant="outline">
              <Timer className="h-4 w-4" aria-hidden="true" />
              {t("tests.add")}
            </LinkButton>
          </>
        }
      />

      <Card className={planAlert ? "mb-6 border-warning/50" : "mb-6"}>
        <CardBody className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <CalendarRange className={planAlert ? "mt-0.5 h-5 w-5 text-warning" : "mt-0.5 h-5 w-5 text-primary"} aria-hidden="true" />
            <div>
              <p className="font-medium text-foreground">{t("plan.dashboardTitle", { max: MINI_TEST_MAX_SCORE })}</p>
              <p className="text-sm text-muted">
                {planAlert === null
                  ? t("plan.noTermHint")
                  : planAlert > 0
                    ? t("plan.attention", { due: plan.summary.due, missing: plan.summary.missing })
                    : t("plan.allGood", { term: plan.term!.name })}
              </p>
            </div>
          </div>
          <LinkButton href="/tests/plan" size="sm" variant={planAlert ? "primary" : "outline"}>
            {t("plan.open")}
          </LinkButton>
        </CardBody>
      </Card>

      <section aria-label={t("dashboard.title")} className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label={t("dashboard.totalStudents")} value={d.totals.students} icon={<Users className="h-4 w-4" />} href="/students" />
        <StatCard label={t("dashboard.totalGroups")} value={d.totals.groups} icon={<GraduationCap className="h-4 w-4" />} href="/groups" />
        <StatCard label={t("dashboard.activeAssignments")} value={d.totals.activeAssignments} icon={<NotebookPen className="h-4 w-4" />} href="/assignments?status=published" />
        <StatCard label={t("dashboard.submittedPapers")} value={d.totals.submitted} icon={<FileStack className="h-4 w-4" />} href="/submissions" />
        <StatCard label={t("dashboard.awaitingReview")} value={d.totals.awaitingReview} icon={<Hourglass className="h-4 w-4" />} href="/grading?filter=awaiting" />
        <StatCard label={t("dashboard.requiringRevision")} value={d.totals.revision} icon={<RotateCcw className="h-4 w-4" />} href="/grading?filter=revision" />
        <StatCard label={t("dashboard.completedGrading")} value={d.totals.completedGrading} icon={<CheckCircle2 className="h-4 w-4" />} href="/grading?filter=graded" />
        <StatCard
          label={t("dashboard.averageScore")}
          value={d.totals.averagePercent === null ? t("common.missing") : `${formatNumber(d.totals.averagePercent, L)}%`}
          hint={d.totals.averagePercent === null ? t("dashboard.noScoresYet") : t("dashboard.averageScoreHint")}
          icon={<Percent className="h-4 w-4" />}
        />
      </section>

      {d.workload.length > 0 && (
        <section aria-labelledby="dash-subjects" className="mt-6">
          <h2 id="dash-subjects" className="mb-3 font-display text-lg font-semibold text-foreground">
            {t("nav.subjects")}
          </h2>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {d.workload.map((w) => (
              <li key={w.subject.id}>
                <Link href={`/subjects/${w.subject.id}`} className="group chamfer island flex h-full overflow-hidden border border-border bg-surface transition-[border-color,transform] hover:-translate-y-0.5 hover:border-primary/40">
                  <SubjectBanner theme={subjectTheme(w.subject)} compact className="w-24 shrink-0 sm:w-28" />
                  <span className="flex min-w-0 flex-col justify-center px-4 py-3">
                    <span className="font-mono text-[11px] text-muted">{w.subject.code}</span>
                    <span className="font-display text-[0.95rem] font-semibold leading-snug text-foreground group-hover:text-primary">{subjectName(w.subject, L)}</span>
                    <span className="mt-1 text-xs text-muted">
                      {t("subjects.assignmentsCount")}: <span className="font-semibold tabular-nums text-foreground">{w.assignments}</span> · {t("subjects.submissionsCount")}:{" "}
                      <span className="font-semibold tabular-nums text-foreground">{w.submissions}</span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={t("dashboard.workloadChart")} />
          <CardBody>
            <WorkloadChart data={d.workload.map((w) => ({ label: subjectName(w.subject, L), assignments: w.assignments, submissions: w.submissions }))} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("dashboard.gradingProgressChart")} />
          <CardBody>
            <ProgressMeter graded={d.grading.graded} total={d.grading.graded + d.grading.ungraded} />
          </CardBody>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title={t("dashboard.submissionStatusChart")} />
          <CardBody>
            <StatusChart data={d.statusChart.map((s) => ({ label: t(`workStatus.${s.status}`), count: s.count }))} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("dashboard.upcomingDeadlines")} />
          <CardBody className="p-0">
            {d.upcoming.length === 0 && d.revisionDeadlines.length === 0 ? (
              <p className="p-5 text-sm text-muted">{t("dashboard.noUpcoming")}</p>
            ) : (
              <ul className="divide-y divide-border">
                {d.upcoming.map(({ assignment, subject }) => {
                  const days = daysUntil(assignment.deadline!);
                  return (
                    <li key={assignment.id} className="px-5 py-3">
                      <Link href={`/assignments/${assignment.id}`} className="font-medium text-foreground hover:text-primary">
                        {assignment.title}
                      </Link>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                        <span>{subjectName(subject, L)}</span>·<span>{formatDate(assignment.deadline, L, true)}</span>
                        <Badge tone={days <= 2 ? "warning" : "neutral"}>{days <= 0 ? t("common.dueToday") : t("common.daysLeft", { n: days })}</Badge>
                      </p>
                    </li>
                  );
                })}
                {d.revisionDeadlines.map(({ submission, assignment }) => (
                  <li key={submission.id} className="px-5 py-3">
                    <Link href={`/submissions/${submission.id}`} className="font-medium text-foreground hover:text-primary">
                      {submission.code} · {assignment?.title}
                    </Link>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <Badge tone="warning">{t("workStatus.revision_required")}</Badge>
                      <span>{formatDate(submission.revision_deadline, L, true)}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader title={t("dashboard.followUps")} />
          <CardBody className="p-0">
            {d.followUps.length === 0 ? (
              <p className="p-5 text-sm text-muted">{t("dashboard.noFollowUps")}</p>
            ) : (
              <ul className="divide-y divide-border">
                {d.followUps.map(({ submission, assignment, student }) => (
                  <li key={submission.id} className="flex flex-wrap items-start justify-between gap-2 px-5 py-3">
                    <div className="min-w-0">
                      <Link href={`/submissions/${submission.id}`} className="font-medium text-foreground hover:text-primary">
                        {submission.code} · {student?.student_code} · {assignment?.title}
                      </Link>
                      <p className="mt-0.5 text-sm text-muted">{submission.follow_up_note}</p>
                    </div>
                    {submission.follow_up_due && (
                      <Badge tone={submission.follow_up_due < new Date().toISOString() ? "danger" : "neutral"}>
                        <AlertCircle className="h-3 w-3" aria-hidden="true" />
                        {formatDate(submission.follow_up_due, L)}
                      </Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}

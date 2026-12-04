import Link from "next/link";
import { Download, FileJson, Pencil } from "lucide-react";
import { Alert, Badge, Card, CardBody, CardHeader, DescriptionList, EmptyState, LinkButton, PageHeader, StatCard, Table, Td, Th } from "@/components/ui";
import { requirePageCtx } from "@/lib/auth/server";
import { testsConfigured } from "@/lib/config";
import { formatDate, formatNumber } from "@/lib/format";
import { subjectName } from "@/lib/services/core";
import { getTestDetail, getTestResults } from "@/lib/tests/manage";
import { makeT } from "@/i18n";
import { orNotFound, titled } from "@/lib/page-meta";
import { DeleteQuestionButton, ImportDialog, QuestionDialog, StatusControls, StudentRowActions } from "./controls";
import { subjectTheme } from "@/lib/subject-theme";

export const generateMetadata = titled("nav.tests");

const STATUS_TONE = { draft: "neutral", published: "success", closed: "warning", archived: "neutral" } as const;
const STATE_TONE = { completed: "success", in_progress: "info", locked: "danger", not_started: "neutral" } as const;
const LETTERS = "ABCDEFGH";

export default async function TestDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePageCtx(["admin", "lecturer"]);
  const t = makeT(ctx.locale);
  const L = ctx.locale;
  const { id } = await params;
  const sp = await searchParams;
  const tab = sp.tab === "results" || sp.tab === "violations" ? sp.tab : "questions";
  const d = await orNotFound(getTestDetail(ctx, id));
  const results = tab === "questions" ? null : await getTestResults(ctx, id);
  const test = d.test;
  const tabs = [
    { key: "questions", label: `${t("tests.questions")} (${d.questions.length})` },
    { key: "results", label: t("tests.results") },
    { key: "violations", label: t("tests.violations") },
  ];
  return (
    <>
      <PageHeader
        art={subjectTheme(d.subject)}
        title={test.title}
        description={`${test.code} · ${subjectName(d.subject, L)} · ${d.groups.map((g) => g.name).join(", ") || t("common.none")}`}
        back={{ href: "/tests", label: t("nav.tests") }}
        actions={
          <>
            <Badge tone={STATUS_TONE[test.status]}>{t(`testStatus.${test.status}`)}</Badge>
            <LinkButton href={`/tests/${id}/edit`} size="sm" variant="outline">
              <Pencil className="h-4 w-4" aria-hidden="true" />
              {t("common.edit")}
            </LinkButton>
            <StatusControls testId={id} status={test.status} released={test.results_released} hasAttempts={d.hasAttempts} />
          </>
        }
      />
      {!testsConfigured() && (
        <Alert tone="warning" className="mb-6">
          {t("tests.notConfigured")}
        </Alert>
      )}
      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={t("tests.settings")} />
          <CardBody>
            <DescriptionList
              items={[
                { label: t("tests.window"), value: `${formatDate(test.opens_at, L, true)} — ${formatDate(test.closes_at, L, true)}` },
                { label: t("tests.maxScore"), value: `${formatNumber(test.max_score, L, 2)} (${t("tests.drawnInfo", { n: d.drawnCount })})` },
                { label: t("tests.perTopic"), value: test.per_topic ?? t("tests.allQuestions") },
                { label: t("tests.maxViolations"), value: test.max_violations },
                {
                  label: t("tests.integrity"),
                  value: [test.lens_mode && t("tests.lensMode"), test.require_fullscreen && t("tests.requireFullscreen")].filter(Boolean).join(" · ") || t("common.none"),
                },
                { label: t("tests.resultsVisibility"), value: test.results_released ? t("tests.released") : test.show_score_immediately ? t("tests.scoreOnly") : t("tests.hidden") },
              ]}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("tests.topics")} />
          <CardBody>
            {d.topics.length === 0 ? (
              <p className="text-sm text-muted">{t("tests.noQuestionsYet")}</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {d.topics.map((tp) => (
                  <li key={tp.topic} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate">{tp.topic}</span>
                    <span className="shrink-0 tabular-nums text-muted">
                      {tp.drawn}/{tp.count}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-muted">{t("tests.drawnHint")}</p>
          </CardBody>
        </Card>
      </div>

      <nav className="mb-4 flex gap-1 border-b border-border" aria-label={t("tests.sections")}>
        {tabs.map((x) => (
          <Link
            key={x.key}
            href={`/tests/${id}${x.key === "questions" ? "" : `?tab=${x.key}`}`}
            aria-current={tab === x.key ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === x.key ? "border-primary text-primary" : "border-transparent text-muted hover:text-foreground"}`}
          >
            {x.label}
          </Link>
        ))}
      </nav>

      {tab === "questions" && (
        <Card>
          <CardHeader
            title={t("tests.questionBank")}
            description={t("tests.questionBankHint")}
            actions={
              <>
                <QuestionDialog testId={id} topics={d.topics.map((x) => x.topic)} trigger="add" />
                <ImportDialog testId={id} hasAttempts={d.hasAttempts} />
                {d.questions.length > 0 && (
                  <a href={`/api/tests/${id}/questions`} className="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-foreground hover:bg-surface-muted">
                    <FileJson className="h-4 w-4" aria-hidden="true" />
                    {t("tests.exportJson")}
                  </a>
                )}
              </>
            }
          />
          {d.questions.length === 0 ? (
            <EmptyState title={t("tests.noQuestionsYet")} description={t("tests.importHint")} />
          ) : (
            <ol className="divide-y divide-border">
              {d.questions.map((q, i) => (
                <li key={q.id} className="flex gap-3 px-5 py-3">
                  <span className="w-6 shrink-0 pt-0.5 text-sm font-semibold text-muted">{i + 1}.</span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="primary">{t(`questionType.${q.type}`)}</Badge>
                      <span className="text-xs text-muted">{q.topic}</span>
                      <span className="text-xs text-muted">
                        · {q.points} {t("runner.points")}
                        {q.seconds ? ` · ${q.seconds}s` : ""}
                      </span>
                    </div>
                    {q.case_text && <p className="line-clamp-2 text-xs italic text-muted">{q.case_text}</p>}
                    <p className="text-sm text-foreground">{q.prompt}</p>
                    {q.options.length > 0 && (
                      <ul className="grid gap-x-4 text-xs sm:grid-cols-2">
                        {q.options.map((o, j) => (
                          <li key={j} className={q.correct.includes(j) ? "font-semibold text-success" : "text-muted"}>
                            {LETTERS[j]}) {o} {q.correct.includes(j) && "✓"}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="flex shrink-0 items-start">
                    <QuestionDialog testId={id} question={q} topics={d.topics.map((x) => x.topic)} trigger="edit" />
                    <DeleteQuestionButton testId={id} questionId={q.id} />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Card>
      )}

      {tab === "results" && results && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
            <StatCard label={t("tests.expected")} value={results.stats.expected} />
            <StatCard label={t("tests.completedCount")} value={results.stats.completed} />
            <StatCard label={t("tests.average")} value={results.stats.average === null ? "—" : `${formatNumber(results.stats.average, L, 2)}/${formatNumber(test.max_score, L)}`} />
            <StatCard label={t("tests.lockedCount")} value={results.stats.locked} />
            <StatCard label={t("tests.needsManual")} value={results.stats.needsManual} />
          </div>
          <Card>
            <CardHeader
              title={t("tests.results")}
              actions={
                <a href={`/api/tests/${id}/export?format=excel`} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium hover:bg-surface-muted">
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {t("tests.exportCsv")}
                </a>
              }
            />
            {results.rows.length === 0 ? (
              <EmptyState title={t("tests.noStudents")} />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>{t("submissions.student")}</Th>
                    <Th>{t("common.status")}</Th>
                    <Th>{t("tests.score")}</Th>
                    <Th>{t("tests.grade5")}</Th>
                    <Th>{t("tests.attemptsCol")}</Th>
                    <Th>{t("tests.violationsCol")}</Th>
                    <Th>{t("common.actions")}</Th>
                  </tr>
                </thead>
                <tbody>
                  {results.rows.map((r) => (
                    <tr key={r.student.id}>
                      <Td>
                        <span className="font-medium">{r.student.full_name}</span>
                        <p className="font-mono text-xs text-muted">{r.student.student_code}</p>
                      </Td>
                      <Td>
                        <Badge tone={STATE_TONE[r.state]}>{t(`tests.rowState.${r.state}`)}</Badge>
                        {r.needsManual && (
                          <span className="ml-1">
                            <Badge tone="warning">{t("tests.needsManual")}</Badge>
                          </span>
                        )}
                      </Td>
                      <Td className="tabular-nums">
                        {r.score === null ? <span className="text-muted">—</span> : <span className="font-semibold">{formatNumber(r.score, L, 2)}</span>}
                        {r.percent !== null && <p className="text-xs text-muted">{formatNumber(r.percent, L)}%</p>}
                      </Td>
                      <Td className="tabular-nums">{r.grade ?? "—"}</Td>
                      <Td className="tabular-nums">
                        {r.attempt ? (
                          <Link href={`/tests/attempts/${r.attempt.id}`} className="text-primary hover:underline">
                            {r.attempts}
                          </Link>
                        ) : (
                          0
                        )}
                      </Td>
                      <Td className="tabular-nums">
                        <span className={r.violations > 0 ? "font-semibold text-danger" : ""}>{r.violations}</span>
                        {r.violationsTotal > r.violations && <span className="text-xs text-muted"> (+{r.violationsTotal - r.violations})</span>}
                      </Td>
                      <Td>
                        <StudentRowActions testId={id} studentId={r.student.id} locked={r.state === "locked"} completed={r.state === "completed"} violations={r.violations} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </>
      )}

      {tab === "violations" && results && (
        <Card>
          <CardHeader title={t("tests.violations")} description={t("tests.violationsHint")} />
          {results.violations.length === 0 ? (
            <EmptyState title={t("tests.noViolations")} />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>{t("common.date")}</Th>
                  <Th>{t("submissions.student")}</Th>
                  <Th>{t("tests.violationKind")}</Th>
                  <Th>{t("common.status")}</Th>
                </tr>
              </thead>
              <tbody>
                {results.violations.map((v) => {
                  const st = results.rows.find((r) => r.student.id === v.student_id)?.student;
                  return (
                    <tr key={v.id}>
                      <Td className="whitespace-nowrap">{formatDate(v.created_at, L, true)}</Td>
                      <Td>
                        {st?.full_name ?? "—"} <span className="font-mono text-xs text-muted">{st?.student_code}</span>
                      </Td>
                      <Td>
                        {t(`violation.${v.kind}`)}
                        {v.details && <p className="text-xs text-muted">{v.details}</p>}
                      </Td>
                      <Td>{v.forgiven ? <Badge>{t("tests.forgiven")}</Badge> : <Badge tone="danger">{t("tests.counted")}</Badge>}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>
      )}
    </>
  );
}

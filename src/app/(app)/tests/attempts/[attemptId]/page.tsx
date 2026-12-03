import { Alert, Badge, Card, CardBody, CardHeader, DescriptionList, PageHeader, Table, Td, Th } from "@/components/ui";
import { requirePageCtx } from "@/lib/auth/server";
import { formatDate, formatNumber } from "@/lib/format";
import { getAttemptReview } from "@/lib/tests/manage";
import { makeT } from "@/i18n";
import { orNotFound, titled } from "@/lib/page-meta";
import { OpenAnswerGradeForm } from "./grade-form";

export const generateMetadata = titled("tests.attemptTitle");

const LETTERS = "ABCDEFGH";
const STATUS_TONE = { in_progress: "info", submitted: "success", timed_out: "warning", cancelled: "danger", voided: "neutral" } as const;

export default async function AttemptReviewPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const ctx = await requirePageCtx(["admin", "lecturer"]);
  const t = makeT(ctx.locale);
  const L = ctx.locale;
  const { attemptId } = await params;
  const r = await orNotFound(getAttemptReview(ctx, attemptId));
  const a = r.attempt;
  return (
    <>
      <PageHeader
        title={t("tests.attemptTitle")}
        description={`${r.student?.student_code ?? ""} · ${r.student?.full_name ?? ""} · ${r.test.title}`}
        back={{ href: `/tests/${r.test.id}?tab=results`, label: r.test.title }}
        actions={<Badge tone={STATUS_TONE[a.status]}>{t(`attemptStatus.${a.status}`)}</Badge>}
      />
      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={t("common.details")} />
          <CardBody>
            <DescriptionList
              items={[
                { label: t("tests.attemptNo"), value: `#${a.attempt_no}` },
                { label: t("tests.startedAt"), value: formatDate(a.started_at, L, true) },
                { label: t("tests.finishedAt"), value: formatDate(a.finished_at, L, true) },
                { label: t("tests.score"), value: a.score === null ? "—" : `${formatNumber(a.score, L, 2)} / ${formatNumber(r.test.max_score, L)}` },
                { label: t("tests.rawScore"), value: a.raw_score === null ? "—" : `${formatNumber(a.raw_score, L, 2)} / ${formatNumber(a.raw_total, L, 2)}` },
                { label: t("tests.grade5"), value: r.result?.grade ?? "—" },
                { label: t("tests.cancelReason"), value: a.cancel_reason ? t(`violation.${a.cancel_reason as "other"}`) : t("common.missing") },
                { label: t("tests.device"), value: a.user_agent ? <span className="text-xs">{a.user_agent}</span> : t("common.missing") },
              ]}
            />
            {a.needs_manual && (
              <Alert tone="warning" className="mt-4">
                {t("tests.needsManualHint")}
              </Alert>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("tests.violations")} />
          <CardBody>
            {r.violations.length === 0 ? (
              <p className="text-sm text-muted">{t("tests.noViolations")}</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {r.violations.map((v) => (
                  <li key={v.id} className="flex items-start justify-between gap-2">
                    <span>
                      {t(`violation.${v.kind}`)}
                      <span className="block text-xs text-muted">{formatDate(v.created_at, L, true)}</span>
                    </span>
                    {v.forgiven ? <Badge>{t("tests.forgiven")}</Badge> : <Badge tone="danger">{t("tests.counted")}</Badge>}
                  </li>
                ))}
              </ul>
            )}
            {r.attempts.length > 1 && (
              <p className="mt-3 text-xs text-muted">{t("tests.otherAttempts", { n: r.attempts.length })}</p>
            )}
          </CardBody>
        </Card>
      </div>
      <Card>
        <CardHeader title={t("tests.answers")} description={t("tests.answersHint")} />
        {r.items.length === 0 ? (
          <CardBody>
            <p className="text-sm text-muted">{t("common.noData")}</p>
          </CardBody>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th className="w-10">#</Th>
                <Th>{t("tests.prompt")}</Th>
                <Th>{t("tests.answer")}</Th>
                <Th>{t("tests.points")}</Th>
              </tr>
            </thead>
            <tbody>
              {r.items.map(({ item, question: q }) => {
                const answered = Boolean(item.response?.length || item.response_text?.trim());
                const pts = item.manual_points ?? item.auto_points;
                return (
                  <tr key={item.id}>
                    <Td className="tabular-nums">{item.position + 1}</Td>
                    <Td className="max-w-xl">
                      <p className="text-xs text-muted">
                        {q?.topic} · {q ? t(`questionType.${q.type}`) : ""}
                      </p>
                      {q?.case_text && <p className="mt-1 line-clamp-3 text-xs italic text-muted">{q.case_text}</p>}
                      <p className="mt-1 text-sm">{q?.prompt}</p>
                      {q && q.type === "case_open" && (
                        <>
                          <div className="mt-2 whitespace-pre-line rounded-md border border-border bg-surface p-3 text-sm">
                            {item.response_text?.trim() ? item.response_text : <span className="text-muted">{t("runner.unanswered")}</span>}
                          </div>
                          {item.response_text?.trim() && a.status !== "cancelled" && a.status !== "in_progress" && (
                            <OpenAnswerGradeForm testId={r.test.id} itemId={item.id} max={item.max_points} points={item.manual_points} comment={item.grader_comment} />
                          )}
                        </>
                      )}
                    </Td>
                    <Td className="text-sm">
                      {q && q.type !== "case_open" ? (
                        <>
                          <span className={pts === item.max_points ? "font-semibold text-success" : answered ? "font-semibold text-danger" : "text-muted"}>
                            {answered ? item.response!.map((i) => LETTERS[i]).join(", ") : t("runner.unanswered")}
                          </span>
                          <p className="text-xs text-muted">
                            {t("tests.key")}: {q.correct.map((i) => LETTERS[i]).join(", ")}
                          </p>
                        </>
                      ) : null}
                      {item.opened_at && item.answered_at && (
                        <p className="text-xs text-muted">{Math.max(0, Math.round((new Date(item.answered_at).getTime() - new Date(item.opened_at).getTime()) / 1000))} s</p>
                      )}
                    </Td>
                    <Td className="tabular-nums">
                      {pts === null ? <Badge tone="warning">{t("runner.pending")}</Badge> : `${formatNumber(pts, L, 2)}/${formatNumber(item.max_points, L, 2)}`}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}

import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { Alert, Badge, Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui";
import { requirePageCtx } from "@/lib/auth/server";
import { getSystemRepo } from "@/lib/backend";
import { formatDate } from "@/lib/format";
import { subjectName } from "@/lib/services/core";
import { listTestsForStudent } from "@/lib/tests/engine";
import { makeT } from "@/i18n";
import { titled } from "@/lib/page-meta";
import { SubjectEmblem } from "@/components/art/subject-art";
import { subjectTheme } from "@/lib/subject-theme";

export const generateMetadata = titled("nav.myTests");

const TONE = { open: "success", upcoming: "info", closed: "neutral", completed: "primary", locked: "danger" } as const;

export default async function MyTestsPage() {
  const ctx = await requirePageCtx(["student"]);
  const t = makeT(ctx.locale);
  const L = ctx.locale;
  const sys = await getSystemRepo();
  if (!sys) {
    return (
      <>
        <PageHeader title={t("nav.myTests")} />
        <Alert tone="warning">{t("tests.notConfigured")}</Alert>
      </>
    );
  }
  const rows = await listTestsForStudent(ctx, { sys });
  return (
    <>
      <PageHeader title={t("nav.myTests")} description={t("runner.listSubtitle")} />
      <Card>
        {rows.length === 0 ? (
          <EmptyState icon={<ClipboardList className="h-10 w-10" />} title={t("runner.listEmpty")} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t("tests.titleField")}</Th>
                <Th>{t("tests.window")}</Th>
                <Th>{t("common.status")}</Th>
                <Th>{t("tests.score")}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.test.id} className="hover:bg-surface-muted/60">
                  <Td className="min-w-[16rem]">
                    <div className="flex items-start gap-3">
                      <SubjectEmblem theme={subjectTheme(r.subject)} size={32} className="mt-0.5" />
                      <div className="min-w-0">
                        <Link href={`/my/tests/${r.test.id}`} className="font-medium text-foreground hover:text-primary">
                          {r.test.title}
                        </Link>
                        <p className="text-xs text-muted">
                          {r.test.code} · {subjectName(r.subject, L)}
                        </p>
                      </div>
                    </div>
                  </Td>
                  <Td className="whitespace-nowrap text-sm">
                    {formatDate(r.test.opens_at, L, true)} — {formatDate(r.test.closes_at, L, true)}
                  </Td>
                  <Td>
                    <Badge tone={TONE[r.state]}>{t(`runner.state.${r.state}`)}</Badge>
                  </Td>
                  <Td className="tabular-nums">
                    {r.score !== null ? (
                      <span className="font-semibold">
                        {r.score}/{r.test.max_score}
                      </span>
                    ) : r.state === "completed" ? (
                      <span className="text-xs text-muted">{t("runner.scoreHiddenShort")}</span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                    {r.needsManual && <p className="text-xs text-muted">{t("runner.pending")}</p>}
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

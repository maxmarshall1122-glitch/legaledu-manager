import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { FilterBar, FilterField } from "@/components/list-controls";
import { Alert, Badge, Card, EmptyState, PageHeader, Select, StatCard, Table, Td, Th } from "@/components/ui";
import { requirePageCtx } from "@/lib/auth/server";
import { getSimilarityReport } from "@/lib/services/integrity";
import { makeT } from "@/i18n";
import { titled } from "@/lib/page-meta";

export const generateMetadata = titled("nav.integrity");

const THRESHOLDS = ["0.3", "0.4", "0.5", "0.6", "0.7", "0.8"];

export default async function IntegrityPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePageCtx(["admin", "lecturer"]);
  const t = makeT(ctx.locale);
  const sp = await searchParams;
  const r = await getSimilarityReport(ctx, { assignment: sp.assignment, threshold: sp.threshold });
  return (
    <>
      <PageHeader title={t("integrity.title")} description={t("integrity.subtitle")} />
      <Alert tone="info" className="mb-6">
        {t("integrity.disclaimer")}
      </Alert>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label={t("integrity.statSubmissions")} value={r.stats.submissions} />
        <StatCard label={t("integrity.statAnalysed")} value={`${r.stats.analysed}/${r.stats.files}`} hint={t("integrity.statAnalysedHint")} />
        <StatCard label={t("integrity.statFlagged")} value={r.stats.flagged} />
        <StatCard label={t("integrity.statPledge")} value={`${r.stats.withPledge}/${r.stats.submissions}`} />
      </div>
      <Card>
        <FilterBar t={t} resetHref="/integrity">
          <FilterField label={t("submissions.assignment")} htmlFor="assignment" className="sm:min-w-64">
            <Select id="assignment" name="assignment" defaultValue={sp.assignment ?? ""}>
              <option value="">{t("common.all")}</option>
              {r.assignments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.title}
                </option>
              ))}
            </Select>
          </FilterField>
          <FilterField label={t("integrity.threshold")} htmlFor="threshold">
            <Select id="threshold" name="threshold" defaultValue={String(r.threshold)}>
              {THRESHOLDS.map((x) => (
                <option key={x} value={x}>
                  ≥ {Math.round(Number(x) * 100)}%
                </option>
              ))}
            </Select>
          </FilterField>
        </FilterBar>
        {r.pairs.length === 0 ? (
          <EmptyState icon={<ShieldCheck className="h-10 w-10" />} title={t("integrity.empty")} description={t("integrity.emptyHint")} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t("submissions.assignment")}</Th>
                <Th>{t("integrity.workA")}</Th>
                <Th>{t("integrity.workB")}</Th>
                <Th>{t("integrity.similarity")}</Th>
              </tr>
            </thead>
            <tbody>
              {r.pairs.map((p) => (
                <tr key={`${p.a.submission.id}:${p.b.submission.id}`} className="hover:bg-surface-muted/60">
                  <Td>
                    <span className="font-mono text-xs">{p.assignment?.code}</span>
                    <p className="text-xs text-muted">{p.assignment?.title}</p>
                  </Td>
                  {[p.a, p.b].map((side) => (
                    <Td key={side.submission.id}>
                      <Link href={`/submissions/${side.submission.id}`} className="font-medium text-foreground hover:text-primary">
                        {side.student?.student_code} — {side.student?.full_name}
                      </Link>
                      <p className="truncate text-xs text-muted">{side.file.original_name}</p>
                    </Td>
                  ))}
                  <Td>
                    <Badge tone={p.identical || p.similarity >= 0.8 ? "danger" : "warning"}>
                      {p.identical ? t("integrity.identical") : `${Math.round(p.similarity * 100)}%`}
                    </Badge>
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

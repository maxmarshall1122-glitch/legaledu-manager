import Link from "next/link";
import { Swords } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { requirePageCtx } from "@/lib/auth/server";
import { formatDate } from "@/lib/format";
import { DEBATE_TONE, listDebatesForStudent } from "@/lib/services/debates";
import { makeT } from "@/i18n";
import { titled } from "@/lib/page-meta";

export const generateMetadata = titled("debates.myTitle");

export default async function MyDebatesPage() {
  const ctx = await requirePageCtx(["student"]);
  const t = makeT(ctx.locale);
  const L = ctx.locale;
  const rows = await listDebatesForStudent(ctx);
  const label = (d: (typeof rows)[number]["debate"], side: "pro" | "con") => (side === "pro" ? d.pro_label || t("debates.pro") : d.con_label || t("debates.con"));
  return (
    <>
      <PageHeader title={t("debates.myTitle")} description={t("debates.mySubtitle")} />
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={<Swords className="h-10 w-10" />} title={t("debates.myEmpty")} />
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {rows.map(({ debate: d, side }) => (
            <li key={d.id}>
              <Card className="h-full p-5">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-xs text-muted">
                    {d.code} · {formatDate(d.opened_at ?? d.created_at, L, true)}
                  </span>
                  <Badge tone={DEBATE_TONE[d.status]}>{t(`debates.status.${d.status}`)}</Badge>
                </div>
                <h2 className="mt-2 font-display text-lg font-semibold leading-snug" lang={d.language}>
                  <Link href={`/my/debates/${d.id}`} className="hover:text-primary">
                    {d.motion}
                  </Link>
                </h2>
                <p className="mt-2 text-sm text-muted">{side ? t("debates.yourSide", { side: label(d, side) }) : t("debates.noSide")}</p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui";
import { requirePageCtx } from "@/lib/auth/server";
import { isStaff } from "@/lib/services/core";
import { makeT } from "@/i18n";
import { titled } from "@/lib/page-meta";
import { guideSections } from "./content";

export const generateMetadata = titled("nav.guide");

export default async function GuidePage() {
  const ctx = await requirePageCtx();
  const t = makeT(ctx.locale);
  const staff = isStaff(ctx.user);
  const sections = guideSections(ctx.locale).filter((s) => staff || s.audience === "all");
  return (
    <>
      <PageHeader title={t("nav.guide")} description={t("guide.subtitle")} />
      <nav aria-label={t("guide.contents")} className="mb-6 flex flex-wrap gap-2">
        {sections.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="rounded-full border border-border bg-surface px-3 py-1 text-sm text-muted hover:text-foreground">
            {s.title}
          </a>
        ))}
      </nav>
      <div className="space-y-6">
        {sections.map((s) => (
          <Card key={s.id} id={s.id} className="scroll-mt-20">
            <CardHeader title={s.title} description={s.intro} />
            <CardBody>
              <ul className="list-disc space-y-2 pl-5 text-sm text-foreground">
                {s.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </CardBody>
          </Card>
        ))}
      </div>
    </>
  );
}

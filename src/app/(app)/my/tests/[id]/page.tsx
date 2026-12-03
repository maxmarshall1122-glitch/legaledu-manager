import { Alert, PageHeader } from "@/components/ui";
import { requirePageCtx } from "@/lib/auth/server";
import { testsConfigured } from "@/lib/backend";
import { makeT } from "@/i18n";
import { titled } from "@/lib/page-meta";
import { TestRunner } from "./runner";

export const generateMetadata = titled("nav.myTests");

/**
 * The page itself has no side effects: the runner opens the test through a
 * server action once, so a re-render of this page can never touch an attempt.
 */
export default async function TakeTestPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePageCtx(["student"]);
  const t = makeT(ctx.locale);
  const { id } = await params;
  if (!testsConfigured()) {
    return (
      <>
        <PageHeader title={t("nav.myTests")} />
        <Alert tone="warning">{t("tests.notConfigured")}</Alert>
      </>
    );
  }
  const student = ctx.user.student_id ? await ctx.repo.get("students", ctx.user.student_id) : null;
  const watermark = `${ctx.user.full_name}${student ? ` · ${student.student_code}` : ""}`;
  return <TestRunner key={id} testId={id} watermark={watermark} />;
}

import { PageHeader } from "@/components/ui";
import { requirePageCtx } from "@/lib/auth/server";
import { listGroups } from "@/lib/services/groups";
import { listSubjects } from "@/lib/services/subjects";
import { makeT } from "@/i18n";
import { titled } from "@/lib/page-meta";
import { TestForm } from "../test-form";

export const generateMetadata = titled("tests.createTitle");

export default async function NewTestPage() {
  const ctx = await requirePageCtx(["admin", "lecturer"]);
  const t = makeT(ctx.locale);
  const [subjects, groups] = await Promise.all([listSubjects(ctx), listGroups(ctx)]);
  return (
    <>
      <PageHeader title={t("tests.createTitle")} description={t("tests.createHint")} back={{ href: "/tests", label: t("nav.tests") }} />
      <TestForm subjects={subjects} groups={groups} />
    </>
  );
}

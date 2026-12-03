import { PageHeader } from "@/components/ui";
import { requirePageCtx } from "@/lib/auth/server";
import { listGroups } from "@/lib/services/groups";
import { listSubjects } from "@/lib/services/subjects";
import { getTestDetail } from "@/lib/tests/manage";
import { makeT } from "@/i18n";
import { orNotFound, titled } from "@/lib/page-meta";
import { TestForm } from "../../test-form";

export const generateMetadata = titled("tests.editTitle");

export default async function EditTestPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePageCtx(["admin", "lecturer"]);
  const t = makeT(ctx.locale);
  const { id } = await params;
  const [d, subjects, groups] = await Promise.all([orNotFound(getTestDetail(ctx, id)), listSubjects(ctx), listGroups(ctx)]);
  return (
    <>
      <PageHeader title={t("tests.editTitle")} description={`${d.test.code} · ${d.test.title}`} back={{ href: `/tests/${id}`, label: d.test.title }} />
      <TestForm subjects={subjects} groups={groups} test={d.test} groupIds={d.groups.map((g) => g.id)} />
    </>
  );
}

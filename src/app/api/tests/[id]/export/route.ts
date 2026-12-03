import { NextResponse } from "next/server";
import { getCtx } from "@/lib/auth/server";
import { toCsv } from "@/lib/csv";
import { AppError } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import { audit, isStaff } from "@/lib/services/core";
import { getTestResults } from "@/lib/tests/manage";
import { makeT } from "@/i18n";

export const dynamic = "force-dynamic";

/** Mini-test results as CSV (staff only). Students who have not finished get empty score cells, not 0. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCtx();
  if (!ctx) return new NextResponse("Unauthorized", { status: 401 });
  if (!isStaff(ctx.user)) return new NextResponse("Forbidden", { status: 403 });
  if (!rateLimit(`export:${ctx.user.id}`, 30, 60_000).ok) return new NextResponse("Too many requests", { status: 429 });
  const { id } = await params;
  let data;
  try {
    data = await getTestResults(ctx, id);
  } catch (e) {
    if (e instanceof AppError && e.code === "not_found") return new NextResponse("Not found", { status: 404 });
    throw e;
  }
  const t = makeT(ctx.locale);
  const csv = toCsv(
    [
      t("reports.columns.studentCode"),
      t("reports.columns.studentName"),
      t("common.status"),
      t("tests.score"),
      t("tests.maxScore"),
      t("tests.percent"),
      t("tests.grade5"),
      t("tests.attemptsCol"),
      t("tests.violationsCol"),
      t("tests.needsManual"),
      t("tests.finishedAt"),
    ],
    data.rows.map((r) => [
      r.student.student_code,
      r.student.full_name,
      t(`tests.rowState.${r.state}`),
      r.score,
      data.test.max_score,
      r.percent,
      r.grade,
      r.attempts,
      r.violations,
      r.state === "completed" ? (r.needsManual ? t("common.yes") : t("common.no")) : null,
      r.state === "completed" ? r.attempt?.finished_at ?? null : null,
    ]),
    { excel: new URL(req.url).searchParams.get("format") === "excel" },
  );
  await audit(ctx, "test.export", "tests", id, { rows: data.rows.length });
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${data.test.code}-results.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

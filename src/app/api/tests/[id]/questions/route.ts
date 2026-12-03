import { NextResponse } from "next/server";
import { getCtx } from "@/lib/auth/server";
import { rateLimit } from "@/lib/rate-limit";
import { audit, isStaff } from "@/lib/services/core";
import { exportQuestionBank } from "@/lib/tests/import";

export const dynamic = "force-dynamic";

/** Question bank (with answer keys) as JSON — staff only, never cached. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCtx();
  if (!ctx) return new NextResponse("Unauthorized", { status: 401 });
  if (!isStaff(ctx.user)) return new NextResponse("Forbidden", { status: 403 });
  if (!rateLimit(`export:${ctx.user.id}`, 30, 60_000).ok) return new NextResponse("Too many requests", { status: 429 });
  const { id } = await params;
  const test = await ctx.repo.get("tests", id).catch(() => null);
  if (!test) return new NextResponse("Not found", { status: 404 });
  const questions = await ctx.repo.list("test_questions", { eq: { test_id: id }, order: { column: "position" } });
  await audit(ctx, "test.export_questions", "tests", id, { count: questions.length });
  return new NextResponse(exportQuestionBank(questions), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${test.code}-questions.json"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

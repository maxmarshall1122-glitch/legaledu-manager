"use client";

import { useState } from "react";
import { gradeOpenAnswerAction } from "@/app/actions/tests";
import { SubmitButton, useAction } from "@/components/client-ui";
import { useI18n } from "@/components/i18n-provider";
import { Field, Input, Textarea } from "@/components/ui";

export function OpenAnswerGradeForm({ testId, itemId, max, points, comment }: { testId: string; itemId: string; max: number; points: number | null; comment: string | null }) {
  const { t, tm } = useI18n();
  const { run, pending } = useAction();
  const [p, setP] = useState(points === null ? "" : String(points));
  const [c, setC] = useState(comment ?? "");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="mt-3 grid gap-3 rounded-md border border-border bg-surface-muted/50 p-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        const res = await run(() => gradeOpenAnswerAction(testId, itemId, p, c || null));
        if (!res.ok) setError(tm(res.fieldErrors?.points ?? res.error));
      }}
    >
      <Field label={t("tests.pointsOf", { max })} htmlFor={`p-${itemId}`} error={error ?? undefined}>
        <Input id={`p-${itemId}`} type="number" step="0.5" min={0} max={max} value={p} onChange={(e) => setP(e.target.value)} required />
      </Field>
      <Field label={t("tests.graderComment")} htmlFor={`c-${itemId}`}>
        <Textarea id={`c-${itemId}`} rows={2} className="min-h-10" maxLength={4000} value={c} onChange={(e) => setC(e.target.value)} />
      </Field>
      <SubmitButton pending={pending}>{t("common.save")}</SubmitButton>
    </form>
  );
}

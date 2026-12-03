"use client";

import { CalendarPlus, Save } from "lucide-react";
import { useState } from "react";
import { planMiniTestsAction, saveTermAction } from "@/app/actions/tests";
import { SubmitButton, useAction } from "@/components/client-ui";
import { useI18n } from "@/components/i18n-provider";
import { Alert, Field, Input, Select } from "@/components/ui";

export function TermForm({ term }: { term: { id: string; name: string; starts_on: string; ends_on: string } | null }) {
  const { t, tm } = useI18n();
  const { run, pending } = useAction();
  const [v, setV] = useState({ name: term?.name ?? "", starts_on: term?.starts_on ?? "", ends_on: term?.ends_on ?? "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <form
      className="grid gap-3 sm:grid-cols-[1fr_10rem_10rem_auto] sm:items-end"
      onSubmit={async (e) => {
        e.preventDefault();
        setErrors({});
        const res = await run(() => saveTermAction(term?.id ?? null, v));
        if (!res.ok) setErrors(res.fieldErrors ?? { name: res.error });
      }}
    >
      <Field label={t("plan.termName")} htmlFor="term-name" required error={errors.name && tm(errors.name)}>
        <Input id="term-name" value={v.name} maxLength={120} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder={t("plan.termPlaceholder")} />
      </Field>
      <Field label={t("plan.startsOn")} htmlFor="term-start" required error={errors.starts_on && tm(errors.starts_on)}>
        <Input id="term-start" type="date" value={v.starts_on} onChange={(e) => setV({ ...v, starts_on: e.target.value })} />
      </Field>
      <Field label={t("plan.endsOn")} htmlFor="term-end" required error={errors.ends_on && tm(errors.ends_on)}>
        <Input id="term-end" type="date" value={v.ends_on} onChange={(e) => setV({ ...v, ends_on: e.target.value })} />
      </Field>
      <SubmitButton pending={pending}>
        <Save className="h-4 w-4" aria-hidden="true" />
        {t("common.save")}
      </SubmitButton>
    </form>
  );
}

export function Planner({ pairs }: { pairs: { subjectId: string; subjectName: string; groups: { id: string; name: string }[] }[] }) {
  const { t, tm } = useI18n();
  const { run, pending } = useAction();
  const [subjectId, setSubjectId] = useState(pairs[0]?.subjectId ?? "");
  const groups = pairs.find((p) => p.subjectId === subjectId)?.groups ?? [];
  const [chosen, setChosen] = useState<string[]>([]);
  const [message, setMessage] = useState<{ tone: "success" | "danger" | "info"; text: string } | null>(null);
  if (pairs.length === 0) return <p className="text-sm text-muted">{t("plan.noPairs")}</p>;
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setMessage(null);
        const ids = chosen.filter((g) => groups.some((x) => x.id === g));
        const res = await run(() => planMiniTestsAction(subjectId, ids));
        if (res.ok) setMessage(res.data > 0 ? { tone: "success", text: t("plan.created", { n: res.data }) } : { tone: "info", text: t("plan.nothingToCreate") });
        else setMessage({ tone: "danger", text: tm(res.error) });
      }}
    >
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <Field label={t("assignments.subject")} htmlFor="plan-subject">
        <Select
          id="plan-subject"
          value={subjectId}
          onChange={(e) => {
            setSubjectId(e.target.value);
            setChosen([]);
          }}
        >
          {pairs.map((p) => (
            <option key={p.subjectId} value={p.subjectId}>
              {p.subjectName}
            </option>
          ))}
        </Select>
      </Field>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">{t("assignments.targetGroups")}</legend>
        <div className="flex flex-wrap gap-2">
          {groups.map((g) => (
            <label key={g.id} className="flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm">
              <input
                type="checkbox"
                checked={chosen.includes(g.id)}
                onChange={(e) => setChosen(e.target.checked ? [...chosen, g.id] : chosen.filter((x) => x !== g.id))}
                className="h-4 w-4 accent-primary"
              />
              {g.name}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-xs text-muted">{t("plan.plannerHint")}</p>
      <SubmitButton pending={pending} disabled={chosen.length === 0}>
        <CalendarPlus className="h-4 w-4" aria-hidden="true" />
        {t("plan.createDrafts")}
      </SubmitButton>
    </form>
  );
}

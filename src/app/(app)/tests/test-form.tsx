"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { createTestAction, updateTestAction } from "@/app/actions/tests";
import { SubmitButton, useAction } from "@/components/client-ui";
import { applyServerErrors, aria } from "@/components/form-utils";
import { useI18n } from "@/components/i18n-provider";
import { Card, CardBody, CardHeader, Field, Input, Select, Textarea } from "@/components/ui";
import { toLocalInput } from "@/lib/format";
import { DEFAULT_TIME_LIMITS, MINI_TEST_MAX_SCORE } from "@/lib/tests/rules";
import { testSettingsSchema } from "@/lib/tests/schemas";
import type { Group, Subject, Test } from "@/lib/types";

type In = z.input<typeof testSettingsSchema>;
type Out = z.output<typeof testSettingsSchema>;

const TYPES = ["single", "multiple", "true_false", "case", "case_open"] as const;

export function TestForm({ subjects, groups, test, groupIds }: { subjects: Subject[]; groups: Group[]; test?: Test; groupIds?: string[] }) {
  const { t, tm, locale } = useI18n();
  const { run, pending } = useAction();
  const router = useRouter();
  const form = useForm<In, unknown, Out>({
    resolver: zodResolver(testSettingsSchema),
    defaultValues: {
      title: test?.title ?? "",
      subject_id: test?.subject_id ?? subjects[0]?.id ?? "",
      group_ids: groupIds ?? [],
      description: test?.description ?? "",
      language: test?.language ?? locale,
      opens_at: toLocalInput(test?.opens_at),
      closes_at: toLocalInput(test?.closes_at),
      per_topic: test?.per_topic ?? "",
      max_score: test?.max_score ?? MINI_TEST_MAX_SCORE,
      time_limits: test?.time_limits ?? DEFAULT_TIME_LIMITS,
      max_violations: test?.max_violations ?? 3,
      lens_mode: test?.lens_mode ?? true,
      require_fullscreen: test?.require_fullscreen ?? true,
      show_score_immediately: test?.show_score_immediately ?? true,
    },
  });
  const e = form.formState.errors;
  const err = (m: unknown) => (m ? tm(String(m)) : undefined);
  const subjectGroups = groups;
  const onSubmit = form.handleSubmit(async (values) => {
    const res = await run(() => (test ? updateTestAction(test.id, values) : createTestAction(values)), {
      onSuccess: (id) => router.push(`/tests/${id}`),
    });
    if (!res.ok) applyServerErrors(res, form.setError);
  });
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <Card>
        <CardHeader title={t("tests.settings")} description={t("tests.settingsHint")} />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label={t("tests.titleField")} htmlFor="title" required error={err(e.title?.message)} className="sm:col-span-2">
            <Input {...aria("title", err(e.title?.message))} {...form.register("title")} maxLength={200} />
          </Field>
          <Field label={t("assignments.subject")} htmlFor="subject_id" required error={err(e.subject_id?.message)}>
            <Select {...aria("subject_id", err(e.subject_id?.message))} {...form.register("subject_id")}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {locale === "uz" ? s.name_uz : s.name_en}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("assignments.language")} htmlFor="language" required>
            <Select id="language" {...form.register("language")}>
              <option value="uz">{t("common.uzbek")}</option>
              <option value="en">{t("common.english")}</option>
            </Select>
          </Field>
          <fieldset className="sm:col-span-2">
            <legend className="mb-1.5 text-sm font-medium">{t("assignments.targetGroups")}</legend>
            <div className="flex flex-wrap gap-2">
              {subjectGroups.map((g) => (
                <label key={g.id} className="flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm">
                  <input type="checkbox" value={g.id} {...form.register("group_ids")} className="h-4 w-4 accent-primary" />
                  {g.name}
                </label>
              ))}
            </div>
            {e.group_ids && <p className="mt-1 text-xs font-medium text-danger">{err(e.group_ids.message)}</p>}
          </fieldset>
          <Field label={t("tests.opensAt")} htmlFor="opens_at" error={err(e.opens_at?.message)}>
            <Input type="datetime-local" {...aria("opens_at", err(e.opens_at?.message))} {...form.register("opens_at")} />
          </Field>
          <Field label={t("tests.closesAt")} htmlFor="closes_at" error={err(e.closes_at?.message)}>
            <Input type="datetime-local" {...aria("closes_at", err(e.closes_at?.message))} {...form.register("closes_at")} />
          </Field>
          <Field label={t("assignments.description")} htmlFor="description" className="sm:col-span-2" hint={t("tests.descriptionHint")}>
            <Textarea id="description" rows={3} maxLength={5000} {...form.register("description")} />
          </Field>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={t("tests.scoring")} />
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <Field label={t("tests.maxScore")} htmlFor="max_score" required error={err(e.max_score?.message)} hint={t("tests.maxScoreHint")}>
            <Input type="number" step="0.5" min={1} max={1000} {...aria("max_score", err(e.max_score?.message), true)} {...form.register("max_score")} />
          </Field>
          <Field label={t("tests.perTopic")} htmlFor="per_topic" error={err(e.per_topic?.message)} hint={t("tests.perTopicHint")}>
            <Input type="number" min={1} max={200} {...aria("per_topic", err(e.per_topic?.message), true)} {...form.register("per_topic")} />
          </Field>
          <Field label={t("tests.maxViolations")} htmlFor="max_violations" required error={err(e.max_violations?.message)} hint={t("tests.maxViolationsHint")}>
            <Input type="number" min={1} max={20} {...aria("max_violations", err(e.max_violations?.message), true)} {...form.register("max_violations")} />
          </Field>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={t("tests.timeLimits")} description={t("tests.timeLimitsHint")} />
        <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          {TYPES.map((ty) => (
            <Field key={ty} label={t(`questionType.${ty}`)} htmlFor={`tl-${ty}`} error={err(e.time_limits?.[ty]?.message)}>
              <Input id={`tl-${ty}`} type="number" min={10} max={7200} {...form.register(`time_limits.${ty}`)} />
            </Field>
          ))}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={t("tests.integrity")} description={t("tests.integrityHint")} />
        <CardBody className="space-y-3">
          {(
            [
              ["lens_mode", "tests.lensMode", "tests.lensModeHint"],
              ["require_fullscreen", "tests.requireFullscreen", "tests.requireFullscreenHint"],
              ["show_score_immediately", "tests.showScore", "tests.showScoreHint"],
            ] as const
          ).map(([name, label, hint]) => (
            <label key={name} className="flex items-start gap-3 text-sm">
              <input type="checkbox" {...form.register(name)} className="mt-0.5 h-4 w-4 accent-primary" />
              <span>
                <span className="font-medium">{t(label)}</span>
                <span className="block text-xs text-muted">{t(hint)}</span>
              </span>
            </label>
          ))}
        </CardBody>
      </Card>
      <div className="flex justify-end">
        <SubmitButton pending={pending}>
          <Save className="h-4 w-4" aria-hidden="true" />
          {test ? t("common.save") : t("tests.createDraft")}
        </SubmitButton>
      </div>
    </form>
  );
}

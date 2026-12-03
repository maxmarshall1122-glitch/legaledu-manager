"use client";

import { Copy, Eye, EyeOff, FileUp, Pencil, Plus, RotateCcw, Send, ShieldCheck, Square, Trash2, Unlock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  allowRetakeAction,
  deleteQuestionAction,
  deleteTestAction,
  duplicateTestAction,
  forgiveViolationsAction,
  importQuestionsAction,
  saveQuestionAction,
  setResultsReleasedAction,
  setTestStatusAction,
  unlockStudentAction,
} from "@/app/actions/tests";
import { ConfirmButton, Modal, SubmitButton, useAction } from "@/components/client-ui";
import { useI18n } from "@/components/i18n-provider";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { DEFAULT_POINTS } from "@/lib/tests/rules";
import type { QuestionType, TestQuestion, TestStatus } from "@/lib/types";

const TYPES: QuestionType[] = ["single", "multiple", "true_false", "case", "case_open"];
const LETTERS = "ABCDEFGH";

export function StatusControls({ testId, status, released, hasAttempts }: { testId: string; status: TestStatus; released: boolean; hasAttempts: boolean }) {
  const { t } = useI18n();
  const { run, pending } = useAction();
  const router = useRouter();
  return (
    <>
      {status === "draft" && (
        <Button size="sm" disabled={pending} onClick={() => run(() => setTestStatusAction(testId, "published"))}>
          <Send className="h-4 w-4" aria-hidden="true" />
          {t("tests.publish")}
        </Button>
      )}
      {status === "published" && (
        <ConfirmButton
          size="sm"
          variant="outline"
          icon={<Square className="h-4 w-4" aria-hidden="true" />}
          label={t("tests.close")}
          title={t("tests.closeTitle")}
          body={t("tests.closeBody")}
          action={() => setTestStatusAction(testId, "closed")}
        />
      )}
      {(status === "closed" || status === "archived") && (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setTestStatusAction(testId, "published"))}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          {t("tests.reopen")}
        </Button>
      )}
      {status === "published" && !hasAttempts && (
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => setTestStatusAction(testId, "draft"))}>
          {t("tests.backToDraft")}
        </Button>
      )}
      <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setResultsReleasedAction(testId, !released))}>
        {released ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        {released ? t("tests.hideResults") : t("tests.releaseResults")}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={pending}
        onClick={() => run(() => duplicateTestAction(testId), { onSuccess: (id) => router.push(`/tests/${id}`) })}
      >
        <Copy className="h-4 w-4" aria-hidden="true" />
        {t("tests.duplicate")}
      </Button>
      <ConfirmButton
        size="sm"
        icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
        label={t("common.delete")}
        title={t("tests.deleteTitle")}
        body={hasAttempts ? t("tests.deleteBodyAttempts") : t("tests.deleteBody")}
        confirmLabel={t("confirm.deleteConfirm")}
        action={() => deleteTestAction(testId)}
        redirectTo="/tests"
      />
    </>
  );
}

type Draft = {
  topic: string;
  type: QuestionType;
  case_text: string;
  prompt: string;
  options: string[];
  correct: number[];
  points: string;
  seconds: string;
};

function emptyDraft(type: QuestionType, topic: string, tf: [string, string]): Draft {
  return {
    topic,
    type,
    case_text: "",
    prompt: "",
    options: type === "true_false" ? [...tf] : type === "case_open" ? [] : ["", "", "", ""],
    correct: [],
    points: String(DEFAULT_POINTS[type]),
    seconds: "",
  };
}

export function QuestionDialog({ testId, question, topics, trigger }: { testId: string; question?: TestQuestion; topics: string[]; trigger: "add" | "edit" }) {
  const { t, tm, locale } = useI18n();
  const { run, pending } = useAction();
  const [open, setOpen] = useState(false);
  const tf: [string, string] = locale === "uz" ? ["Toʻgʻri", "Notoʻgʻri"] : ["True", "False"];
  const fromQuestion = (q: TestQuestion): Draft => ({
    topic: q.topic,
    type: q.type,
    case_text: q.case_text ?? "",
    prompt: q.prompt,
    options: q.options,
    correct: q.correct,
    points: String(q.points),
    seconds: q.seconds ? String(q.seconds) : "",
  });
  const [d, setD] = useState<Draft>(() => (question ? fromQuestion(question) : emptyDraft("single", topics[topics.length - 1] ?? "", tf)));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (patch: Partial<Draft>) => setD((cur) => ({ ...cur, ...patch }));
  const changeType = (type: QuestionType) =>
    setD((cur) => {
      const base = emptyDraft(type, cur.topic, tf);
      return {
        ...base,
        prompt: cur.prompt,
        case_text: cur.case_text,
        options: type === "true_false" || type === "case_open" ? base.options : cur.options.length >= 2 ? cur.options : base.options,
        correct: type === "multiple" ? cur.correct : cur.correct.slice(0, 1),
      };
    });
  const choice = d.type !== "case_open";
  const save = async () => {
    setErrors({});
    const res = await run(
      () =>
        saveQuestionAction(testId, question?.id ?? null, {
          topic: d.topic,
          type: d.type,
          case_text: d.case_text,
          prompt: d.prompt,
          options: choice ? d.options : [],
          correct: choice ? d.correct : [],
          points: d.points,
          seconds: d.seconds,
        }),
      {
        onSuccess: () => {
          setOpen(false);
          if (!question) setD(emptyDraft(d.type, d.topic, tf));
        },
      },
    );
    if (!res.ok) setErrors({ _: res.error, ...(res.fieldErrors ?? {}) });
  };
  return (
    <>
      {trigger === "add" ? (
        <Button size="sm" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t("tests.addQuestion")}
        </Button>
      ) : (
        <Button size="sm" variant="ghost" onClick={() => setOpen(true)} aria-label={t("common.edit")}>
          <Pencil className="h-4 w-4" aria-hidden="true" />
        </Button>
      )}
      <Modal open={open} onOpenChange={setOpen} title={question ? t("tests.editQuestion") : t("tests.addQuestion")} wide>
        <div className="space-y-4">
          {errors._ && <Alert tone="danger">{tm(errors._)}</Alert>}
          {question && <Alert tone="info">{t("tests.editRegradeNote")}</Alert>}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t("tests.topic")} htmlFor="q-topic" required error={errors.topic && tm(errors.topic)} className="sm:col-span-2">
              <Input id="q-topic" list="q-topics" value={d.topic} onChange={(e) => set({ topic: e.target.value })} maxLength={200} placeholder={t("tests.topicPlaceholder")} />
              <datalist id="q-topics">
                {topics.map((x) => (
                  <option key={x} value={x} />
                ))}
              </datalist>
            </Field>
            <Field label={t("tests.questionType")} htmlFor="q-type" required>
              <Select id="q-type" value={d.type} onChange={(e) => changeType(e.target.value as QuestionType)}>
                {TYPES.map((ty) => (
                  <option key={ty} value={ty}>
                    {t(`questionType.${ty}`)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {(d.type === "case" || d.type === "case_open") && (
            <Field label={t("tests.caseText")} htmlFor="q-case" required error={errors.case_text && tm(errors.case_text)} hint={t("tests.caseTextHint")}>
              <Textarea id="q-case" rows={5} maxLength={8000} value={d.case_text} onChange={(e) => set({ case_text: e.target.value })} />
            </Field>
          )}
          <Field label={t("tests.prompt")} htmlFor="q-prompt" required error={errors.prompt && tm(errors.prompt)}>
            <Textarea id="q-prompt" rows={3} maxLength={4000} value={d.prompt} onChange={(e) => set({ prompt: e.target.value })} />
          </Field>
          {choice && (
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium">
                {t("tests.options")} <span className="text-xs font-normal text-muted">— {d.type === "multiple" ? t("tests.markAllCorrect") : t("tests.markOneCorrect")}</span>
              </legend>
              <div className="space-y-2">
                {d.options.map((o, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      type={d.type === "multiple" ? "checkbox" : "radio"}
                      name="q-correct"
                      checked={d.correct.includes(i)}
                      onChange={() =>
                        set({ correct: d.type === "multiple" ? (d.correct.includes(i) ? d.correct.filter((x) => x !== i) : [...d.correct, i].sort()) : [i] })
                      }
                      aria-label={t("tests.correctOption", { letter: LETTERS[i] })}
                      className="h-4 w-4 accent-primary"
                    />
                    <span className="w-5 text-sm font-semibold text-muted">{LETTERS[i]}</span>
                    <Input
                      value={o}
                      onChange={(e) => set({ options: d.options.map((x, j) => (j === i ? e.target.value : x)) })}
                      maxLength={1000}
                      aria-label={t("tests.optionN", { letter: LETTERS[i] })}
                      disabled={d.type === "true_false"}
                    />
                    {d.type !== "true_false" && d.options.length > 2 && (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={t("common.remove")}
                        onClick={() =>
                          set({
                            options: d.options.filter((_, j) => j !== i),
                            correct: d.correct.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x)),
                          })
                        }
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              {d.type !== "true_false" && d.options.length < 8 && (
                <Button size="sm" variant="ghost" className="mt-2" onClick={() => set({ options: [...d.options, ""] })}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t("tests.addOption")}
                </Button>
              )}
              {(errors.options || errors.correct) && <p className="mt-1 text-xs font-medium text-danger">{tm(errors.options ?? errors.correct)}</p>}
            </fieldset>
          )}
          {!choice && <Alert tone="info">{t("tests.caseOpenNote")}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("tests.points")} htmlFor="q-points" required error={errors.points && tm(errors.points)}>
              <Input id="q-points" type="number" step="0.5" min={0.5} max={100} value={d.points} onChange={(e) => set({ points: e.target.value })} />
            </Field>
            <Field label={t("tests.secondsOverride")} htmlFor="q-seconds" hint={t("tests.secondsOverrideHint")} error={errors.seconds && tm(errors.seconds)}>
              <Input id="q-seconds" type="number" min={10} max={7200} value={d.seconds} onChange={(e) => set({ seconds: e.target.value })} />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("common.cancel")}
            </Button>
            <SubmitButton pending={pending} type="button" onClick={save}>
              {t("common.save")}
            </SubmitButton>
          </div>
        </div>
      </Modal>
    </>
  );
}

export function DeleteQuestionButton({ testId, questionId }: { testId: string; questionId: string }) {
  const { t } = useI18n();
  return (
    <ConfirmButton
      size="sm"
      variant="ghost"
      ariaLabel={t("common.delete")}
      icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
      label=""
      title={t("tests.deleteQuestionTitle")}
      body={t("confirm.irreversible")}
      confirmLabel={t("confirm.deleteConfirm")}
      action={() => deleteQuestionAction(testId, questionId)}
    />
  );
}

export function ImportDialog({ testId, hasAttempts }: { testId: string; hasAttempts: boolean }) {
  const { t, tm } = useI18n();
  const { run, pending } = useAction();
  const [open, setOpen] = useState(false);
  const [json, setJson] = useState("");
  const [mode, setMode] = useState<"append" | "replace">("append");
  const [report, setReport] = useState<{ imported: number; skipped: number; errors: { index: number; message: string }[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <FileUp className="h-4 w-4" aria-hidden="true" />
        {t("tests.import")}
      </Button>
      <Modal open={open} onOpenChange={setOpen} title={t("tests.importTitle")} description={t("tests.importHint")} wide>
        <div className="space-y-4">
          {error && <Alert tone="danger">{error}</Alert>}
          {report && (
            <Alert tone={report.skipped ? "warning" : "success"}>
              {t("tests.importDone", { imported: report.imported, skipped: report.skipped })}
              {report.errors.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-xs">
                  {report.errors.map((e) => (
                    <li key={e.index}>
                      #{e.index + 1}: {tm(e.message)}
                    </li>
                  ))}
                </ul>
              )}
            </Alert>
          )}
          <Field label={t("tests.importFile")} htmlFor="imp-file">
            <input
              id="imp-file"
              type="file"
              accept=".json,application/json"
              className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary-soft file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                if (f.size > 5_000_000) return setError(t("tests.importTooLarge"));
                setJson(await f.text());
              }}
            />
          </Field>
          <Field label={t("tests.importPaste")} htmlFor="imp-json">
            <Textarea id="imp-json" rows={8} value={json} onChange={(e) => setJson(e.target.value)} className="font-mono text-xs" spellCheck={false} />
          </Field>
          <Field label={t("tests.importMode")} htmlFor="imp-mode">
            <Select id="imp-mode" value={mode} onChange={(e) => setMode(e.target.value as "append" | "replace")}>
              <option value="append">{t("tests.importAppend")}</option>
              <option value="replace" disabled={hasAttempts}>
                {t("tests.importReplace")}
              </option>
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("common.close")}
            </Button>
            <SubmitButton
              type="button"
              pending={pending}
              disabled={!json.trim()}
              onClick={async () => {
                setError(null);
                setReport(null);
                const res = await run(() => importQuestionsAction(testId, json, mode));
                if (res.ok) setReport(res.data);
                else setError(tm(res.error));
              }}
            >
              {t("tests.import")}
            </SubmitButton>
          </div>
        </div>
      </Modal>
    </>
  );
}

export function StudentRowActions({ testId, studentId, locked, completed, violations }: { testId: string; studentId: string; locked: boolean; completed: boolean; violations: number }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap gap-1">
      {(locked || violations > 0) && (
        <ConfirmButton
          size="sm"
          variant="outline"
          icon={locked ? <Unlock className="h-4 w-4" aria-hidden="true" /> : <ShieldCheck className="h-4 w-4" aria-hidden="true" />}
          label={t(locked ? "tests.unlock" : "tests.forgive")}
          title={t(locked ? "tests.unlockTitle" : "tests.forgiveTitle")}
          body={t(locked ? "tests.unlockBody" : "tests.forgiveBody")}
          action={() => (locked ? unlockStudentAction(testId, studentId) : forgiveViolationsAction(testId, studentId))}
        />
      )}
      {completed && (
        <ConfirmButton
          size="sm"
          variant="outline"
          icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
          label={t("tests.allowRetake")}
          title={t("tests.allowRetakeTitle")}
          body={t("tests.allowRetakeBody")}
          action={() => allowRetakeAction(testId, studentId)}
        />
      )}
    </div>
  );
}

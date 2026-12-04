"use client";

import { Link2, Plus, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { uploadSubmissionAction } from "@/app/actions/work";
import { SubmitButton, useAction } from "./client-ui";
import { useI18n } from "./i18n-provider";
import { Alert, Field, Input, Select, Textarea, buttonClass } from "./ui";

const MAX_LINKS = 5;

const ACCEPT = ".pdf,.docx,.pptx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain";

/**
 * Upload form used by staff (choose assignment + student) and by students
 * (fixed assignment, own record). Client-side checks are only a convenience;
 * the server re-validates type, signature, size and permissions.
 */
export function UploadForm({
  assignments,
  studentsByAssignment,
  fixedAssignmentId,
  defaultAssignmentId,
  maxMb,
  maxFiles,
  onDone,
  submitLabel,
}: {
  assignments?: { id: string; label: string }[];
  studentsByAssignment?: Record<string, { id: string; label: string }[]>;
  fixedAssignmentId?: string;
  defaultAssignmentId?: string;
  maxMb: number;
  maxFiles: number;
  onDone?: () => void;
  submitLabel?: string;
}) {
  const { t, tm } = useI18n();
  const { run, pending } = useAction();
  const [assignmentId, setAssignmentId] = useState(fixedAssignmentId ?? defaultAssignmentId ?? assignments?.[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [linkRows, setLinkRows] = useState<number[]>([0]);
  const formRef = useRef<HTMLFormElement>(null);
  const students = studentsByAssignment?.[assignmentId] ?? [];

  return (
    <form
      ref={formRef}
      className="space-y-4"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        const fd = new FormData(e.currentTarget);
        const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
        const urls = fd.getAll("link_url").map((u) => String(u).trim()).filter(Boolean);
        if (files.length === 0 && urls.length === 0) return setError(t("validation.fileOrLinkRequired"));
        const badUrl = urls.find((u) => !/^https:\/\/[^\s/]+\.[^\s]+$/i.test(u));
        if (badUrl) return setError(t("validation.linkHttps", { url: badUrl.slice(0, 80) }));
        if (files.length > maxFiles) return setError(t("validation.tooManyFiles", { n: maxFiles }));
        const tooBig = files.find((f) => f.size > maxMb * 1024 * 1024);
        if (tooBig) return setError(t("validation.fileSize", { name: tooBig.name }));
        const badType = files.find((f) => !/\.(pdf|docx|pptx|txt)$/i.test(f.name));
        if (badType) return setError(t("validation.fileType", { name: badType.name }));
        if (!studentsByAssignment && fd.get("integrity_confirmed") !== "on") return setError(t("submissions.pledgeRequired"));
        const res = await run(() => uploadSubmissionAction(fd));
        if (res.ok) {
          formRef.current?.reset();
          setLinkRows([Date.now()]);
          onDone?.();
        } else setError(tm(res.error));
      }}
    >
      {error && <Alert tone="danger">{error}</Alert>}
      {fixedAssignmentId ? (
        <input type="hidden" name="assignment_id" value={fixedAssignmentId} />
      ) : (
        <Field label={t("submissions.assignment")} htmlFor="u-assignment" required>
          <Select id="u-assignment" name="assignment_id" value={assignmentId} onChange={(e) => setAssignmentId(e.target.value)}>
            {assignments?.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {studentsByAssignment && (
        <Field label={t("submissions.student")} htmlFor="u-student" required>
          <Select id="u-student" name="student_id" required>
            {students.length === 0 && <option value="">{t("common.none")}</option>}
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field label={t("submissions.files")} htmlFor="u-files" hint={t("submissions.uploadHint", { size: maxMb, count: maxFiles })}>
        <input
          id="u-files"
          name="files"
          type="file"
          multiple
          accept={ACCEPT}
          aria-describedby="u-files-hint"
          className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary-soft file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary"
        />
      </Field>
      <fieldset className="space-y-2">
        <legend className="flex items-center gap-1.5 text-sm font-medium text-foreground">
          <Link2 className="h-4 w-4 text-muted" aria-hidden="true" />
          {t("links.legend")}
        </legend>
        <p id="u-links-hint" className="text-xs text-muted">
          {t("links.hint", { n: MAX_LINKS })}
        </p>
        {linkRows.map((key, i) => (
          <div key={key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-[3px] border border-border/70 bg-surface-muted/40 p-2">
            <Input className="col-span-2" name="link_url" type="url" inputMode="url" autoComplete="off" spellCheck={false} placeholder="https://www.canva.com/design/…" aria-label={`${t("links.url")} ${i + 1}`} aria-describedby="u-links-hint" maxLength={2048} />
            <Input name="link_title" type="text" placeholder={t("links.titlePlaceholder")} aria-label={`${t("links.title")} ${i + 1}`} maxLength={120} />
            <button
              type="button"
              className={buttonClass("ghost", "icon", "justify-self-end")}
              aria-label={t("links.remove", { n: i + 1 })}
              disabled={linkRows.length === 1}
              onClick={() => setLinkRows((rows) => rows.filter((r) => r !== key))}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ))}
        {linkRows.length < MAX_LINKS && (
          <button type="button" className={buttonClass("outline", "sm")} onClick={() => setLinkRows((rows) => [...rows, Date.now()])}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t("links.add")}
          </button>
        )}
      </fieldset>
      <Field label={studentsByAssignment ? t("submissions.comment") : t("portal.commentLabel")} htmlFor="u-comment">
        <Textarea id="u-comment" name="comment" rows={3} maxLength={2000} />
      </Field>
      {!studentsByAssignment && (
        <label className="flex items-start gap-2.5 rounded-md border border-border bg-surface-muted/60 p-3 text-sm text-foreground">
          <input type="checkbox" name="integrity_confirmed" required className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
          <span>{t("submissions.pledge")}</span>
        </label>
      )}
      <div className="flex justify-end">
        <SubmitButton pending={pending}>
          <Upload className="h-4 w-4" aria-hidden="true" />
          {submitLabel ?? t("common.upload")}
        </SubmitButton>
      </div>
    </form>
  );
}

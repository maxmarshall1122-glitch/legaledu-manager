"use client";

import { CornerDownRight, EyeOff, Eye, Maximize, Pause, Play, Plus, RotateCcw, Save, Send, Shuffle, Star, Vote } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  assignSidesAction,
  castVoteAction,
  createDebateAction,
  deleteDebateAction,
  joinDebateAction,
  moderateArgumentAction,
  postArgumentAction,
  setDebateStatusAction,
  updateDebateAction,
} from "@/app/actions/debates";
import { STARTER_MOTIONS } from "@/lib/debate-motions";
import type { DebateBoard } from "@/lib/services/debates";
import type { Debate, DebateSide, Group, Subject } from "@/lib/types";
import { ConfirmButton, Modal, SubmitButton, useAction } from "./client-ui";
import { useI18n } from "./i18n-provider";
import { Alert, Badge, Button, Field, Input, Select, Textarea, cn } from "./ui";

export const SIDE_COLOR: Record<DebateSide, string> = { pro: "var(--chart-1)", con: "var(--chart-2)" };

export function useSideLabel() {
  const { t } = useI18n();
  return (d: Pick<Debate, "pro_label" | "con_label">, side: DebateSide) => (side === "pro" ? d.pro_label || t("debates.pro") : d.con_label || t("debates.con"));
}

/* ---------- create / edit ---------- */

export function DebateForm({ subjects, groups, debate, groupIds, onDone }: { subjects: Subject[]; groups: Group[]; debate?: Debate; groupIds?: string[]; onDone?: (id: string) => void }) {
  const { t, tm, locale } = useI18n();
  const { run, pending } = useAction();
  const [motion, setMotion] = useState(debate?.motion ?? "");
  const [language, setLanguage] = useState<"uz" | "en">(debate?.language ?? locale);
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const values = {
          motion,
          description: String(fd.get("description") ?? ""),
          subject_id: String(fd.get("subject_id") ?? ""),
          language,
          pro_label: String(fd.get("pro_label") ?? ""),
          con_label: String(fd.get("con_label") ?? ""),
          speaking_seconds: Number(fd.get("speaking_seconds") ?? 120),
          group_ids: fd.getAll("group_ids").map(String),
          open_now: fd.get("open_now") === "on",
        };
        const res = await run(() => (debate ? updateDebateAction(debate.id, values) : createDebateAction(values)));
        if (res.ok) {
          setErrors({});
          onDone?.(res.data);
        } else setErrors(res.fieldErrors ?? {});
      }}
    >
      {!debate && (
        <Field label={t("debates.starter")} htmlFor="d-starter" hint={t("debates.starterHint")}>
          <Select
            id="d-starter"
            defaultValue=""
            onChange={(e) => {
              const m = STARTER_MOTIONS.find((x) => x.id === e.target.value);
              if (m) setMotion(m[language]);
            }}
          >
            <option value="">—</option>
            {STARTER_MOTIONS.map((m) => (
              <option key={m.id} value={m.id}>
                {m[locale]}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field label={t("debates.motion")} htmlFor="d-motion" required hint={t("debates.motionHint")} error={errors.motion ? tm(errors.motion) : undefined}>
        <Textarea id="d-motion" rows={2} maxLength={300} value={motion} onChange={(e) => setMotion(e.target.value)} lang={language} required />
      </Field>
      <Field label={t("debates.context")} htmlFor="d-description">
        <Textarea id="d-description" name="description" rows={3} maxLength={5000} defaultValue={debate?.description ?? ""} lang={language} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("assignments.subject")} htmlFor="d-subject">
          <Select id="d-subject" name="subject_id" defaultValue={debate?.subject_id ?? ""}>
            <option value="">{t("common.none")}</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {locale === "uz" ? s.name_uz : s.name_en}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("debates.language")} htmlFor="d-language">
          <Select id="d-language" value={language} onChange={(e) => setLanguage(e.target.value === "en" ? "en" : "uz")}>
            <option value="uz">Oʻzbekcha</option>
            <option value="en">English</option>
          </Select>
        </Field>
        <Field label={t("debates.proLabel")} htmlFor="d-pro" hint={t("debates.labelHint", { side: t("debates.pro") })}>
          <Input id="d-pro" name="pro_label" maxLength={60} defaultValue={debate?.pro_label ?? ""} placeholder={t("debates.pro")} />
        </Field>
        <Field label={t("debates.conLabel")} htmlFor="d-con" hint={t("debates.labelHint", { side: t("debates.con") })}>
          <Input id="d-con" name="con_label" maxLength={60} defaultValue={debate?.con_label ?? ""} placeholder={t("debates.con")} />
        </Field>
        <Field label={t("debates.speakingSeconds")} htmlFor="d-seconds" error={errors.speaking_seconds ? tm(errors.speaking_seconds) : undefined}>
          <Input id="d-seconds" name="speaking_seconds" type="number" min={15} max={1800} step={15} defaultValue={debate?.speaking_seconds ?? 120} />
        </Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-foreground">
          {t("debates.groups")} <span className="text-danger">*</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {groups.map((g) => (
            <label key={g.id} className="chamfer-sm flex items-center gap-2 border border-border bg-surface px-3 py-1.5 text-sm">
              <input type="checkbox" name="group_ids" value={g.id} defaultChecked={groupIds?.includes(g.id)} className="h-4 w-4 accent-primary" />
              {g.name}
            </label>
          ))}
        </div>
        {errors.group_ids && <p className="mt-1 text-xs font-medium text-danger">{tm(errors.group_ids)}</p>}
      </fieldset>
      {!debate && (
        <label className="flex items-start gap-2.5 rounded-md border border-border bg-surface-muted/60 p-3 text-sm text-foreground">
          <input type="checkbox" name="open_now" defaultChecked className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
          <span>{t("debates.openNow")}</span>
        </label>
      )}
      <div className="flex justify-end">
        <SubmitButton pending={pending}>
          {debate ? <Save className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
          {debate ? t("common.save") : t("debates.create")}
        </SubmitButton>
      </div>
    </form>
  );
}

/* ---------- live updates ---------- */

/** Refreshes the server-rendered board every few seconds while the tab is visible. */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) router.refresh();
    }, seconds * 1000);
    return () => window.clearInterval(id);
  }, [router, seconds]);
  return null;
}

/* ---------- the board ---------- */

function timeOf(iso: string, locale: string) {
  return new Date(iso).toLocaleTimeString(locale === "uz" ? "uz-UZ" : "en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function VoteBar({ board, large }: { board: DebateBoard; large?: boolean }) {
  const { t } = useI18n();
  const label = useSideLabel();
  const v = board.votes;
  if (!v || v.pro === null || v.con === null) return null;
  const total = v.pro + v.con;
  const pro = total ? Math.round((v.pro / total) * 100) : 50;
  return (
    <div>
      <div className={cn("flex justify-between font-mono text-xs uppercase tracking-[0.1em] text-muted", large && "text-sm")}>
        <span>
          {label(board.debate, "pro")}: {v.pro}
        </span>
        <span>{t("debates.votesCast", { n: total })}</span>
        <span>
          {label(board.debate, "con")}: {v.con}
        </span>
      </div>
      <div className={cn("chamfer-sm mt-1.5 flex overflow-hidden border border-border", large ? "h-5" : "h-3")} role="img" aria-label={t("debates.voteSplit", { pro: v.pro, con: v.con })}>
        {total === 0 ? (
          <span className="w-full bg-surface-muted" />
        ) : (
          <>
            <span style={{ width: `${pro}%`, background: SIDE_COLOR.pro }} />
            <span style={{ width: `${100 - pro}%`, background: SIDE_COLOR.con }} />
          </>
        )}
      </div>
    </div>
  );
}

export function DebateColumns({ board, mode, onReply }: { board: DebateBoard; mode: "staff" | "student" | "live"; onReply?: (id: string) => void }) {
  const { t, locale } = useI18n();
  const label = useSideLabel();
  const { run } = useAction();
  const byId = new Map(board.arguments.map((a) => [a.id, a]));
  const large = mode === "live";
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {(["pro", "con"] as const).map((side) => {
        const items = board.arguments.filter((a) => a.side === side);
        return (
          <section key={side} aria-label={label(board.debate, side)} className="min-w-0">
            <header className="mb-3 flex items-center justify-between gap-2 border-b-[3px] pb-2" style={{ borderColor: SIDE_COLOR[side] }}>
              <h2 className={cn("font-display font-semibold text-foreground", large ? "text-2xl" : "text-base")}>{label(board.debate, side)}</h2>
              <span className="font-mono text-xs text-muted">
                {board.sides ? t("debates.sideCount", { people: board.sides[side], args: items.length }) : t("debates.argCount", { n: items.length })}
              </span>
            </header>
            {items.length === 0 ? (
              <p className="text-sm text-muted">{t("debates.noArguments")}</p>
            ) : (
              <ul className="space-y-2.5">
                {items.map((a) => {
                  const target = a.reply_to ? byId.get(a.reply_to) : null;
                  return (
                    <li key={a.id} className={cn("chamfer-sm relative border border-border bg-surface pl-4 pr-3 py-2.5", a.hidden && "opacity-60", a.highlighted && "ring-2 ring-[var(--signal)]")}>
                      <span className="absolute inset-y-0 left-0 w-1" style={{ background: SIDE_COLOR[side] }} aria-hidden="true" />
                      {target && (
                        <p className="mb-1 flex items-start gap-1 text-xs text-muted">
                          <CornerDownRight className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                          <span className="line-clamp-1">
                            {t("debates.replyTo")}: {target.body}
                          </span>
                        </p>
                      )}
                      <p className={cn("whitespace-pre-line text-foreground", large ? "text-lg leading-snug" : "text-sm")} lang={board.debate.language}>
                        {a.body}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                        <span className="font-medium text-foreground/80">{a.mine ? t("debates.you") : a.author}</span>
                        <span className="font-mono">{timeOf(a.created_at, locale)}</span>
                        {a.highlighted && (
                          <span className="inline-flex items-center gap-1 rounded-[3px] bg-[var(--signal)] px-1.5 font-mono text-[10px] font-semibold uppercase text-[var(--signal-ink)]">
                            <Star className="h-3 w-3" aria-hidden="true" />
                            {t("debates.strongPoint")}
                          </span>
                        )}
                        {a.hidden && <Badge tone="neutral">{t("debates.hidden")}</Badge>}
                        {mode === "student" && onReply && board.debate.status === "open" && board.mySide && board.mySide !== side && (
                          <button type="button" onClick={() => onReply(a.id)} className="font-medium text-primary hover:underline">
                            {t("debates.rebut")}
                          </button>
                        )}
                        {mode === "staff" && (
                          <span className="ml-auto flex gap-1">
                            <button
                              type="button"
                              className="chamfer-sm p-1 hover:bg-surface-muted hover:text-foreground"
                              aria-pressed={a.highlighted}
                              aria-label={a.highlighted ? t("debates.unhighlight") : t("debates.highlight")}
                              onClick={() => run(() => moderateArgumentAction(board.debate.id, a.id, { highlighted: !a.highlighted }))}
                            >
                              <Star className={cn("h-3.5 w-3.5", a.highlighted && "fill-current")} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="chamfer-sm p-1 hover:bg-surface-muted hover:text-foreground"
                              aria-pressed={a.hidden}
                              aria-label={a.hidden ? t("debates.unhide") : t("debates.hide")}
                              onClick={() => run(() => moderateArgumentAction(board.debate.id, a.id, { hidden: !a.hidden }))}
                            >
                              {a.hidden ? <Eye className="h-3.5 w-3.5" aria-hidden="true" /> : <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />}
                            </button>
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

/* ---------- student view: board and actions side by side ---------- */

export function StudentDebateView({ board }: { board: DebateBoard }) {
  const { t, tm } = useI18n();
  const label = useSideLabel();
  const { run, pending } = useAction();
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const d = board.debate;
  const target = replyTo ? board.arguments.find((a) => a.id === replyTo) : null;
  const textRef = useRef<HTMLTextAreaElement>(null);

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="min-w-0 lg:col-span-2">
        <DebateColumns
          board={board}
          mode="student"
          onReply={(id) => {
            setReplyTo(id);
            textRef.current?.focus();
          }}
        />
      </div>
      <aside className="chamfer island ticks h-fit space-y-5 border border-border bg-surface p-5 lg:sticky lg:top-24">
        {d.status === "open" && (
          <section aria-labelledby="side-h">
            <h2 id="side-h" className="mb-2 font-display text-base font-semibold">
              {board.mySide ? t("debates.yourSide", { side: label(d, board.mySide) }) : t("debates.chooseSide")}
            </h2>
            {board.myAssigned && <p className="mb-2 text-sm text-muted">{t("debates.assignedNote")}</p>}
            {(!board.mySide || board.canSwitch) && (
              <div className="grid grid-cols-2 gap-2">
                {(["pro", "con"] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    disabled={pending || board.mySide === side}
                    aria-pressed={board.mySide === side}
                    onClick={() => run(() => joinDebateAction(d.id, side))}
                    className={cn(
                      "chamfer-sm border-2 px-3 py-3 text-left text-sm font-semibold text-foreground transition-colors disabled:cursor-default",
                      board.mySide === side ? "bg-surface-muted" : "border-border bg-surface hover:bg-surface-muted",
                    )}
                    style={board.mySide === side ? { borderColor: SIDE_COLOR[side] } : undefined}
                  >
                    <span className="mb-1 block h-1 w-8" style={{ background: SIDE_COLOR[side] }} aria-hidden="true" />
                    {label(d, side)}
                  </button>
                ))}
              </div>
            )}
            {board.mySide && !board.canSwitch && !board.myAssigned && <p className="text-sm text-muted">{t("debates.sideLockedNote")}</p>}
          </section>
        )}

        {d.status === "open" && board.mySide && (
          <form
            className="space-y-2"
            onSubmit={async (e) => {
              e.preventDefault();
              setError(null);
              if (body.trim().length < 3) return setError(t("debates.argumentTooShort"));
              const res = await run(() => postArgumentAction(d.id, { body, reply_to: replyTo }));
              if (res.ok) {
                setBody("");
                setReplyTo(null);
              } else setError(tm(res.error));
            }}
          >
            <label htmlFor="arg-body" className="block font-display text-base font-semibold">
              {target ? t("debates.writeRebuttal") : t("debates.writeArgument", { side: label(d, board.mySide) })}
            </label>
            {target && (
              <div className="flex items-start justify-between gap-2 rounded-md border border-border bg-surface-muted/60 p-2 text-xs text-muted">
                <span className="line-clamp-2">
                  {t("debates.replyTo")}: {target.body}
                </span>
                <button type="button" className="shrink-0 font-medium text-primary hover:underline" onClick={() => setReplyTo(null)}>
                  {t("common.cancel")}
                </button>
              </div>
            )}
            {error && <Alert tone="danger">{error}</Alert>}
            <Textarea id="arg-body" ref={textRef} rows={5} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} lang={d.language} placeholder={t("debates.argumentPlaceholder")} />
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-muted">{body.length}/2000</span>
              <SubmitButton pending={pending}>
                <Send className="h-4 w-4" aria-hidden="true" />
                {t("debates.post")}
              </SubmitButton>
            </div>
          </form>
        )}

        {d.status === "voting" && (
          <section aria-labelledby="vote-h">
            <h2 id="vote-h" className="mb-1 font-display text-base font-semibold">
              {t("debates.voteTitle")}
            </h2>
            <p className="mb-2 text-sm text-muted">{t("debates.voteHint")}</p>
            <div className="grid grid-cols-2 gap-2">
              {(["pro", "con"] as const).map((side) => (
                <Button key={side} variant={board.myVote === side ? "primary" : "outline"} disabled={pending} aria-pressed={board.myVote === side} onClick={() => run(() => castVoteAction(d.id, side))}>
                  <Vote className="h-4 w-4" aria-hidden="true" />
                  {label(d, side)}
                </Button>
              ))}
            </div>
            {board.myVote && <p className="mt-2 text-sm text-muted">{t("debates.youVoted", { side: label(d, board.myVote) })}</p>}
          </section>
        )}

        {d.status === "closed" && (
          <section className="space-y-3">
            <p className="text-sm text-muted">{t("debates.closedNote")}</p>
            <VoteBar board={board} />
          </section>
        )}
        {!board.full && <p className="text-xs text-muted">{t("debates.limitedView")}</p>}
      </aside>
    </div>
  );
}

/* ---------- projector ---------- */

export function SpeakerTimer({ seconds, debate }: { seconds: number; debate: Debate }) {
  const { t } = useI18n();
  const label = useSideLabel();
  const [left, setLeft] = useState(seconds);
  const [running, setRunning] = useState(false);
  const [side, setSide] = useState<DebateSide>("pro");
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setLeft((x) => Math.max(0, x - 1)), 1000);
    return () => window.clearInterval(id);
  }, [running]);
  const done = left === 0;
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  return (
    <div className="ink hero chamfer flex flex-wrap items-center gap-4 px-5 py-4">
      <div className="min-w-0">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">{t("debates.speaker")}</p>
        <div className="mt-1 flex gap-1.5">
          {(["pro", "con"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={side === s}
              onClick={() => {
                setSide(s);
                setLeft(seconds);
                setRunning(false);
              }}
              className={cn("chamfer-sm border px-2.5 py-1 text-sm font-semibold", side === s ? "border-transparent text-[var(--ink-ground)]" : "border-border text-foreground")}
              style={side === s ? { background: SIDE_COLOR[s] } : undefined}
            >
              {label(debate, s)}
            </button>
          ))}
        </div>
      </div>
      <p className={cn("ml-auto font-mono text-5xl font-bold tabular-nums sm:text-6xl", done ? "text-[var(--danger)]" : "text-foreground")} role="timer" aria-live="off" aria-label={t("debates.timeLeft", { time: `${mm}:${ss}` })}>
        {mm}:{ss}
      </p>
      <div className="flex gap-2">
        <Button onClick={() => setRunning((r) => !r)} disabled={done} aria-label={running ? t("debates.pauseTimer") : t("debates.startTimer")}>
          {running ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            setLeft(seconds);
            setRunning(false);
          }}
          aria-label={t("debates.resetTimer")}
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

export function FullscreenButton({ targetId }: { targetId: string }) {
  const { t } = useI18n();
  return (
    <Button
      variant="outline"
      onClick={() => {
        const el = document.getElementById(targetId);
        if (!document.fullscreenElement) void el?.requestFullscreen?.().catch(() => undefined);
        else void document.exitFullscreen().catch(() => undefined);
      }}
    >
      <Maximize className="h-4 w-4" aria-hidden="true" />
      {t("debates.fullscreen")}
    </Button>
  );
}

export function AssignSidesButtons({ id, disabled }: { id: string; disabled?: boolean }) {
  const { t } = useI18n();
  const { run, pending } = useAction();
  return (
    <span className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" disabled={disabled || pending} onClick={() => run(() => assignSidesAction(id, "fill"))}>
        <Shuffle className="h-4 w-4" aria-hidden="true" />
        {t("debates.assignFill")}
      </Button>
      <Button variant="ghost" size="sm" disabled={disabled || pending} onClick={() => run(() => assignSidesAction(id, "all"))}>
        {t("debates.assignAll")}
      </Button>
    </span>
  );
}

/* ---------- staff controls ---------- */

export function NewDebateButton({ subjects, groups }: { subjects: Subject[]; groups: Group[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t("debates.add")}
      </Button>
      <Modal open={open} onOpenChange={setOpen} title={t("debates.add")} description={t("debates.subtitle")} wide>
        <DebateForm
          subjects={subjects}
          groups={groups}
          onDone={(id) => {
            setOpen(false);
            router.push(`/debates/${id}`);
          }}
        />
      </Modal>
    </>
  );
}

const NEXT: Record<Debate["status"], { to: Debate["status"]; key: "debates.toOpen" | "debates.toVoting" | "debates.toClosed" | "debates.reopen" | "debates.backToDraft"; primary?: boolean }[]> = {
  draft: [{ to: "open", key: "debates.toOpen", primary: true }],
  open: [
    { to: "voting", key: "debates.toVoting", primary: true },
    { to: "closed", key: "debates.toClosed" },
    { to: "draft", key: "debates.backToDraft" },
  ],
  voting: [
    { to: "closed", key: "debates.toClosed", primary: true },
    { to: "open", key: "debates.reopen" },
  ],
  closed: [
    { to: "open", key: "debates.reopen" },
    { to: "voting", key: "debates.toVoting" },
  ],
};

export function DebateControls({ debate, subjects, groups, groupIds }: { debate: Debate; subjects: Subject[]; groups: Group[]; groupIds: string[] }) {
  const { t } = useI18n();
  const { run, pending } = useAction();
  const [edit, setEdit] = useState(false);
  return (
    <>
      {NEXT[debate.status].map((n) => (
        <Button key={n.to} variant={n.primary ? "primary" : "outline"} size="sm" disabled={pending} onClick={() => run(() => setDebateStatusAction(debate.id, n.to))}>
          {t(n.key)}
        </Button>
      ))}
      <Button variant="outline" size="sm" onClick={() => setEdit(true)}>
        {t("debates.edit")}
      </Button>
      <ConfirmButton label={t("common.delete")} title={t("debates.deleteTitle")} body={t("debates.deleteBody")} action={() => deleteDebateAction(debate.id)} redirectTo="/debates" />
      <Modal open={edit} onOpenChange={setEdit} title={t("debates.editTitle")} wide>
        <DebateForm subjects={subjects} groups={groups} debate={debate} groupIds={groupIds} onDone={() => setEdit(false)} />
      </Modal>
    </>
  );
}

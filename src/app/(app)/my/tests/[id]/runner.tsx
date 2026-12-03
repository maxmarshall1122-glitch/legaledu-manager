"use client";

import { AlertTriangle, CheckCircle2, Clock, Expand, Loader2, Lock, ShieldAlert, ShieldCheck, Timer } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  answerAction,
  currentStepAction,
  finishAttemptAction,
  openTestAction,
  reportViolationAction,
  startAttemptAction,
} from "@/app/actions/runner";
import { useI18n } from "@/components/i18n-provider";
import { Alert, Badge, Button, Card, CardBody, CardHeader, cn, LinkButton, Textarea } from "@/components/ui";
import type { QuestionView, ResultView, StepResult, TestOverview, ViolationOutcome } from "@/lib/tests/engine";
import type { AttemptStatus, ViolationKind } from "@/lib/types";
import { LensText, Watermark } from "./lens";

type Phase =
  | { name: "loading" }
  | { name: "error"; message: string }
  | { name: "overview"; ov: TestOverview }
  | { name: "running"; q: QuestionView }
  | { name: "violation"; kind: ViolationKind; outcome: ViolationOutcome | null }
  | { name: "finished"; status: AttemptStatus; result: ResultView | null; scoreHidden: boolean };

const LETTERS = "ABCDEFGH";
/** Focus may be lost briefly (system pop-ups); longer than this counts as leaving the test. */
const BLUR_GRACE_MS = 1500;
/** Time allowed to return to full screen after leaving it. */
const FULLSCREEN_GRACE_S = 5;
/** Detectors start after the full-screen transition has settled. */
const ARM_DELAY_MS = 1200;

function fmt(sec: number) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

function fullscreenSupported() {
  return typeof document !== "undefined" && Boolean(document.fullscreenEnabled && document.documentElement.requestFullscreen);
}

async function exitFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
  } catch {
    // ignore
  }
}

function Ring({ left, total }: { left: number; total: number }) {
  const r = 20;
  const c = 2 * Math.PI * r;
  const frac = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
  const tone = frac < 0.15 ? "text-danger" : frac < 0.35 ? "text-warning" : "text-primary";
  return (
    <div className={cn("relative h-14 w-14 shrink-0", tone)} role="timer" aria-live="off">
      <svg viewBox="0 0 48 48" className="h-14 w-14 -rotate-90" aria-hidden="true">
        <circle cx="24" cy="24" r={r} className="fill-none stroke-border" strokeWidth="4" />
        <circle cx="24" cy="24" r={r} className="fill-none stroke-current transition-[stroke-dashoffset] duration-300" strokeWidth="4" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold tabular-nums">{fmt(left)}</span>
    </div>
  );
}

function ResultCard({ result, scoreHidden, status }: { result: ResultView | null; scoreHidden: boolean; status: AttemptStatus }) {
  const { t } = useI18n();
  if (!result) {
    return (
      <Alert tone="info">
        {status === "timed_out" ? `${t("runner.timedOut")} ` : ""}
        {scoreHidden ? t("runner.scoreHidden") : t("runner.saved")}
      </Alert>
    );
  }
  return (
    <div className="space-y-4">
      {result.status === "timed_out" && <Alert tone="warning">{t("runner.timedOut")}</Alert>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-border p-4 text-center">
          <p className="text-xs text-muted">{t("tests.score")}</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums text-primary">
            {result.score ?? "—"}
            <span className="text-base text-muted">/{result.maxScore}</span>
          </p>
        </div>
        <div className="rounded-lg border border-border p-4 text-center">
          <p className="text-xs text-muted">{t("tests.percent")}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{result.percent ?? "—"}%</p>
        </div>
        <div className="rounded-lg border border-border p-4 text-center">
          <p className="text-xs text-muted">{t("tests.grade5")}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{result.grade ?? "—"}</p>
        </div>
        <div className="rounded-lg border border-border p-4 text-center">
          <p className="text-xs text-muted">{t("runner.correct")}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {result.correctCount}/{result.itemCount}
          </p>
        </div>
      </div>
      {result.needsManual && <Alert tone="info">{t("runner.needsManual")}</Alert>}
      {result.topics.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold">{t("runner.byTopic")}</h3>
          <ul className="space-y-1.5">
            {result.topics.map((tp) => (
              <li key={tp.topic} className="text-sm">
                <div className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">{tp.topic}</span>
                  <span className="tabular-nums text-muted">
                    {tp.earned}/{tp.total}
                  </span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-surface-muted">
                  <div className="h-1.5 rounded-full bg-primary" style={{ width: `${tp.total ? Math.round((tp.earned / tp.total) * 100) : 0}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {result.items && (
        <div>
          <h3 className="mb-2 text-sm font-semibold">{t("runner.details")}</h3>
          <ol className="space-y-2">
            {result.items.map((it) => (
              <li key={it.position} className="rounded-md border border-border p-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="mr-1 font-semibold">{it.position + 1}.</span>
                    {it.prompt}
                  </span>
                  <Badge tone={it.points === null ? "neutral" : it.points >= it.maxPoints ? "success" : it.points > 0 ? "warning" : "danger"}>
                    {it.points === null ? t("runner.pending") : `${it.points}/${it.maxPoints}`}
                  </Badge>
                </div>
                {!it.answered && <p className="mt-1 text-xs text-muted">{t("runner.unanswered")}</p>}
                {it.comment && <p className="mt-1 text-xs text-muted">{it.comment}</p>}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

export function TestRunner({ testId, watermark }: { testId: string; watermark: string }) {
  const { t, tm, locale } = useI18n();
  const [phase, setPhase] = useState<Phase>({ name: "loading" });
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [text, setText] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [fsLost, setFsLost] = useState<number | null>(null);

  const session = useRef<{ attemptId: string; nonce: string } | null>(null);
  const [timing, setTiming] = useState<{ q: number; qTotal: number; attempt: number }>({ q: 0, qTotal: 1, attempt: 0 });
  const [lensMode, setLensMode] = useState(false);
  const fired = useRef(false);
  const opened = useRef(false);
  const autoSent = useRef<number | null>(null);
  const requireFs = useRef(false);

  const running = phase.name === "running";
  const q = running ? phase.q : null;

  // ---- Loading the overview (opening this page cancels an unfinished attempt on the server) ----
  const loadOverview = useCallback(async () => {
    setPhase({ name: "loading" });
    try {
      const res = await openTestAction(testId);
      if (!res.ok) return setPhase({ name: "error", message: tm(res.error) });
      setPhase({ name: "overview", ov: res.data });
    } catch {
      setPhase({ name: "error", message: t("runner.network") });
    }
  }, [testId, t, tm]);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    // Tell other open copies of this test that a new window was opened.
    try {
      const bc = new BroadcastChannel("legaledu-tests");
      bc.postMessage({ type: "opened", testId });
      bc.close();
    } catch {
      // BroadcastChannel unsupported: the server still detects reloads and second windows.
    }
    void loadOverview();
  }, [loadOverview, testId]);

  // ---- Applying a step from the server ----
  const applyStep = useCallback(async (step: StepResult) => {
    if (step.kind === "question") {
      const v = step.question;
      const at = Date.now();
      setTiming({ q: at + v.secondsLeft * 1000, qTotal: Math.max(1, v.secondsLeft), attempt: at + v.attemptSecondsLeft * 1000 });
      setNow(at);
      autoSent.current = null;
      setSelected([]);
      setText("");
      setPhase({ name: "running", q: v });
      return;
    }
    session.current = null;
    await exitFullscreen();
    if (step.status === "cancelled" || step.status === "voided") {
      setPhase({ name: "violation", kind: "other", outcome: null });
      return;
    }
    setPhase({ name: "finished", status: step.status, result: step.result, scoreHidden: step.scoreHidden });
  }, []);

  const call = useCallback(
    async (fn: () => Promise<{ ok: true; data: StepResult } | { ok: false; error: string }>) => {
      setBusy(true);
      setNotice(null);
      try {
        const res = await fn();
        if (!res.ok) {
          if (res.error === "tests.sessionMismatch") {
            session.current = null;
            await exitFullscreen();
            setPhase({ name: "error", message: tm(res.error) });
          } else setNotice(tm(res.error));
          return;
        }
        await applyStep(res.data);
      } catch {
        setNotice(t("runner.network"));
      } finally {
        setBusy(false);
      }
    },
    [applyStep, t, tm],
  );

  // ---- Violations ----
  const violate = useCallback(
    async (kind: ViolationKind, details?: string) => {
      const s = session.current;
      if (!s || fired.current) return;
      fired.current = true;
      session.current = null;
      setFsLost(null);
      setPhase({ name: "violation", kind, outcome: null });
      void exitFullscreen();
      try {
        const res = await reportViolationAction(s.attemptId, s.nonce, kind, details ?? null);
        if (res.ok) setPhase({ name: "violation", kind, outcome: res.data });
      } catch {
        // The server also cancels the attempt the next time this test is opened.
      }
    },
    [],
  );

  // ---- Start ----
  const start = async (ov: TestOverview) => {
    requireFs.current = ov.test.requireFullscreen && fullscreenSupported();
    setLensMode(ov.test.lensMode);
    if (requireFs.current) {
      try {
        await document.documentElement.requestFullscreen({ navigationUI: "hide" });
      } catch {
        setNotice(t("runner.fullscreenFailed"));
        return;
      }
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await startAttemptAction(testId, agreed);
      if (!res.ok) {
        await exitFullscreen();
        setNotice(tm(res.error));
        return;
      }
      session.current = { attemptId: res.data.attemptId, nonce: res.data.nonce };
      fired.current = false;
      try {
        window.history.pushState({ legaleduTest: res.data.attemptId }, "");
      } catch {
        // ignore
      }
      await applyStep(res.data.step);
    } catch {
      await exitFullscreen();
      setNotice(t("runner.network"));
    } finally {
      setBusy(false);
    }
  };

  const submitAnswer = useCallback(
    (auto = false) => {
      const s = session.current;
      if (!s || !q) return;
      if (auto) {
        if (autoSent.current === q.position) return;
        autoSent.current = q.position;
      }
      const answer = q.type === "case_open" ? { text } : { choices: selected };
      void call(() => answerAction(s.attemptId, s.nonce, q.position, answer));
    },
    [call, q, selected, text],
  );

  const finish = () => {
    const s = session.current;
    if (!s) return;
    if (!window.confirm(t("runner.finishConfirm"))) return;
    void call(() => finishAttemptAction(s.attemptId, s.nonce));
  };

  // ---- Timers ----
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [running]);

  const qLeft = running ? (timing.q - now) / 1000 : 0;
  const attemptLeft = running ? (timing.attempt - now) / 1000 : 0;

  useEffect(() => {
    if (!running || busy) return;
    if (attemptLeft <= 0) {
      const s = session.current;
      if (s && autoSent.current !== -1) {
        autoSent.current = -1;
        void call(() => currentStepAction(s.attemptId, s.nonce));
      }
    } else if (qLeft <= 0) submitAnswer(true);
  }, [running, busy, qLeft, attemptLeft, submitAnswer, call]);

  // ---- Integrity detectors (active only while a question is on screen) ----
  useEffect(() => {
    if (!running) return;
    let armed = false;
    const timers: number[] = [];
    const arm = window.setTimeout(() => (armed = true), ARM_DELAY_MS);
    const fire = (kind: ViolationKind, details?: string) => void violate(kind, details);
    // Focus, visibility and fullscreen events can fire while the browser is still entering
    // fullscreen, so those count only after ARM_DELAY_MS. Shortcut keys count immediately.
    const fireArmed = (kind: ViolationKind) => armed && fire(kind);

    const onVisibility = () => document.hidden && fireArmed("tab_hidden");
    const onBlur = () => {
      timers.push(window.setTimeout(() => !document.hasFocus() && fireArmed("window_blur"), BLUR_GRACE_MS));
    };
    const onFullscreen = () => {
      if (!requireFs.current || !armed) return;
      setFsLost(document.fullscreenElement ? null : Date.now());
    };
    const onPopState = () => {
      fire("back_navigation");
    };
    const onBeforePrint = () => fire("print");
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === "F12" || (mod && e.shiftKey && ["i", "j", "c", "k"].includes(k)) || (e.metaKey && e.altKey && ["i", "j", "c"].includes(k)) || (mod && k === "u")) {
        e.preventDefault();
        return fire("devtools", e.key);
      }
      if (e.key === "PrintScreen" || (e.metaKey && e.shiftKey && ["3", "4", "5", "s"].includes(k))) {
        e.preventDefault();
        return fire("screenshot", e.key);
      }
      if (mod && k === "p") {
        e.preventDefault();
        return fire("print");
      }
      if (mod && ["c", "x", "a", "s", "f", "g"].includes(k)) e.preventDefault();
    };
    const onKeyUp = (e: KeyboardEvent) => e.key === "PrintScreen" && fire("screenshot", "PrintScreen");
    const block = (e: Event) => e.preventDefault();
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel("legaledu-tests");
      bc.onmessage = (m) => (m.data as { type?: string })?.type === "opened" && fire("second_window");
    } catch {
      bc = null;
    }

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFullscreen);
    window.addEventListener("popstate", onPopState);
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    for (const ev of ["copy", "cut", "paste", "contextmenu", "dragstart", "drop", "selectstart"]) document.addEventListener(ev, block, true);
    return () => {
      window.clearTimeout(arm);
      timers.forEach((x) => window.clearTimeout(x));
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFullscreen);
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
      for (const ev of ["copy", "cut", "paste", "contextmenu", "dragstart", "drop", "selectstart"]) document.removeEventListener(ev, block, true);
      bc?.close();
    };
  }, [running, violate]);

  // Leaving the page inside the app (e.g. a link) while an attempt runs also cancels it.
  useEffect(
    () => () => {
      const s = session.current;
      if (s && !fired.current) {
        fired.current = true;
        void reportViolationAction(s.attemptId, s.nonce, "back_navigation", "left the test page");
        void exitFullscreen();
      }
    },
    [],
  );

  // Leaving full screen: a short window to return, otherwise it is a violation.
  const fsLeft = fsLost === null ? null : FULLSCREEN_GRACE_S - (now - fsLost) / 1000;
  useEffect(() => {
    if (fsLeft !== null && fsLeft <= 0) void violate("fullscreen_exit");
  }, [fsLeft, violate]);

  const lensBlocks = useMemo(() => {
    if (!q) return [];
    const blocks = [];
    if (q.caseText) blocks.push({ text: `${t("runner.caseLabel")}: ${q.caseText}` });
    blocks.push({ text: q.prompt, strong: true, gap: q.caseText ? 1 : 0 });
    q.options.forEach((o, i) => blocks.push({ text: `${LETTERS[i]}) ${o}`, gap: i === 0 ? 1 : 0 }));
    return blocks;
  }, [q, t]);

  // ---------------------------------------------------------------------------
  // Screens
  // ---------------------------------------------------------------------------
  if (phase.name === "loading") {
    return (
      <div className="flex items-center gap-2 py-16 text-muted" role="status">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
        {t("common.loading")}
      </div>
    );
  }

  if (phase.name === "error") {
    return (
      <Card>
        <CardBody className="space-y-4">
          <Alert tone="danger">{phase.message}</Alert>
          <div className="flex gap-2">
            <Button onClick={() => void loadOverview()}>{t("errors.retry")}</Button>
            <LinkButton href="/my/tests" variant="outline">
              {t("runner.backToList")}
            </LinkButton>
          </div>
        </CardBody>
      </Card>
    );
  }

  if (phase.name === "violation") {
    const o = phase.outcome;
    return (
      <Card className="border-danger/40">
        <CardBody className="space-y-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-danger" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-semibold text-foreground">{t("runner.violationTitle")}</h2>
              <p className="mt-1 text-sm text-muted">
                {phase.kind !== "other" ? t(`violation.${phase.kind}`) : t("runner.attemptCancelled")}
              </p>
            </div>
          </div>
          {o ? (
            o.locked ? (
              <Alert tone="danger">{t("runner.lockedNow", { n: o.violations, max: o.maxViolations })}</Alert>
            ) : (
              <Alert tone="warning">{t("runner.restartInfo", { n: o.violations, max: o.maxViolations })}</Alert>
            )
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              {t("runner.recording")}
            </p>
          )}
          <Button onClick={() => void loadOverview()}>{t("runner.backToRules")}</Button>
        </CardBody>
      </Card>
    );
  }

  if (phase.name === "finished") {
    return (
      <Card>
        <CardHeader title={t("runner.finishedTitle")} />
        <CardBody className="space-y-4">
          <p className="flex items-center gap-2 text-sm text-success">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            {t("runner.saved")}
          </p>
          <ResultCard result={phase.result} scoreHidden={phase.scoreHidden} status={phase.status} />
          <LinkButton href="/my/tests" variant="outline">
            {t("runner.backToList")}
          </LinkButton>
        </CardBody>
      </Card>
    );
  }

  if (phase.name === "overview") {
    const ov = phase.ov;
    const subject = ov.test.subjectName ? (locale === "uz" ? ov.test.subjectName.uz : ov.test.subjectName.en) : "";
    const fsNote = ov.test.requireFullscreen && !fullscreenSupported();
    return (
      <div className="space-y-6">
        {ov.abandoned && <Alert tone="danger">{t("runner.abandoned", { n: ov.violations, max: ov.test.maxViolations })}</Alert>}
        {notice && <Alert tone="danger">{notice}</Alert>}
        <Card>
          <CardHeader title={ov.test.title} description={`${ov.test.code} · ${subject}`} />
          <CardBody className="space-y-4">
            {ov.test.description && <p className="whitespace-pre-line text-sm text-foreground">{ov.test.description}</p>}
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs text-muted">{t("tests.questions")}</dt>
                <dd className="font-semibold tabular-nums">{ov.test.questionCount}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t("tests.maxScore")}</dt>
                <dd className="font-semibold tabular-nums">{ov.test.maxScore}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t("runner.estimated")}</dt>
                <dd className="font-semibold tabular-nums">≈ {Math.max(1, Math.round(ov.test.estimatedSeconds / 60))} {t("runner.minutes")}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t("runner.violationsLeft")}</dt>
                <dd className={cn("font-semibold tabular-nums", ov.violations > 0 && "text-danger")}>
                  {ov.violations}/{ov.test.maxViolations}
                </dd>
              </div>
            </dl>
            {ov.test.topics.length > 0 && (
              <p className="text-xs text-muted">
                {t("runner.topics")}: {ov.test.topics.join(" · ")}
              </p>
            )}
          </CardBody>
        </Card>

        {ov.result || ov.scoreHidden ? (
          <Card>
            <CardHeader title={t("runner.yourResult")} />
            <CardBody>
              <ResultCard result={ov.result} scoreHidden={ov.scoreHidden} status={ov.result?.status ?? "submitted"} />
            </CardBody>
          </Card>
        ) : ov.locked ? (
          <Alert tone="danger" className="flex items-start gap-2">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t("runner.locked", { max: ov.test.maxViolations })}</span>
          </Alert>
        ) : ov.windowState === "upcoming" ? (
          <Alert tone="info">{t("runner.notYetOpen", { date: new Date(ov.test.opensAt!).toLocaleString() })}</Alert>
        ) : ov.windowState === "closed" ? (
          <Alert tone="warning">{t("runner.closed")}</Alert>
        ) : (
          <Card>
            <CardHeader title={t("runner.rulesTitle")} description={t("runner.rulesSubtitle")} />
            <CardBody className="space-y-4">
              <ul className="space-y-2 text-sm text-foreground">
                {(
                  [
                    ["runner.rule1", Clock],
                    ["runner.rule2", Timer],
                    ["runner.rule3", Expand],
                    ["runner.rule4", AlertTriangle],
                    ["runner.rule5", ShieldAlert],
                    ["runner.rule6", ShieldCheck],
                  ] as const
                ).map(([key, Icon]) => (
                  <li key={key} className="flex items-start gap-2">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>{t(key, { max: ov.test.maxViolations })}</span>
                  </li>
                ))}
                {ov.test.lensMode && (
                  <li className="flex items-start gap-2">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>{t("runner.ruleLens")}</span>
                  </li>
                )}
              </ul>
              {fsNote && <Alert tone="info">{t("runner.noFullscreenDevice")}</Alert>}
              <label className="flex items-start gap-2.5 rounded-md border border-border bg-surface-muted/60 p-3 text-sm">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
                <span>{t("runner.agree")}</span>
              </label>
              <Button onClick={() => void start(ov)} disabled={!agreed || busy || !ov.canStart} className="w-full justify-center sm:w-auto">
                {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {ov.violations > 0 ? t("runner.restart") : t("runner.start")}
              </Button>
            </CardBody>
          </Card>
        )}
        <Link href="/my/tests" className="inline-block text-sm text-muted hover:text-foreground">
          ← {t("runner.backToList")}
        </Link>
      </div>
    );
  }

  // ---- Running ----
  const view = phase.q;
  const choice = view.type !== "case_open";
  const toggle = (i: number) =>
    setSelected((cur) => (view.multiple ? (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].sort()) : cur[0] === i ? [] : [i]));
  return (
    <div className="test-runner fixed inset-0 z-40 overflow-y-auto bg-background select-none">
      <div className="relative mx-auto max-w-3xl px-4 py-5 sm:px-8 sm:py-8">
      {fsLeft !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 p-6" role="alertdialog" aria-modal="true" aria-labelledby="fs-title">
          <div className="max-w-sm space-y-4 text-center">
            <Expand className="mx-auto h-8 w-8 text-danger" aria-hidden="true" />
            <h2 id="fs-title" className="text-lg font-semibold">
              {t("runner.fullscreenLost", { s: Math.max(0, Math.ceil(fsLeft)) })}
            </h2>
            <Button
              onClick={async () => {
                try {
                  await document.documentElement.requestFullscreen({ navigationUI: "hide" });
                  setFsLost(null);
                } catch {
                  // still counting down
                }
              }}
            >
              {t("runner.returnFullscreen")}
            </Button>
          </div>
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Ring left={qLeft} total={timing.qTotal} />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted">
            {t("runner.questionOf", { n: view.position + 1, total: view.total })} · {view.points} {t("runner.points")}
          </p>
          <p className="truncate text-sm font-medium">{view.topic}</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted">{t("runner.totalLeft")}</p>
          <p className={cn("font-mono text-lg font-semibold tabular-nums", attemptLeft < 60 && "text-danger")}>{fmt(attemptLeft)}</p>
        </div>
      </div>
      <ol className="mb-4 flex flex-wrap gap-1" aria-label={t("runner.progress")}>
        {Array.from({ length: view.total }, (_, i) => (
          <li
            key={i}
            className={cn(
              "flex h-6 min-w-6 items-center justify-center rounded px-1 text-[11px] font-semibold tabular-nums",
              i < view.position ? "bg-primary text-primary-foreground" : i === view.position ? "border-2 border-primary text-primary" : "bg-surface-muted text-muted",
            )}
            aria-current={i === view.position ? "step" : undefined}
          >
            {i + 1}
          </li>
        ))}
      </ol>
      {notice && <Alert tone="danger" className="mb-3">{notice}</Alert>}
      <Card className="relative overflow-hidden">
        <Watermark text={watermark} />
        <CardBody className="relative space-y-4">
          <div className="flex flex-wrap gap-2">
            <Badge tone="primary">{t(`questionType.${view.type}`)}</Badge>
            {view.multiple && <Badge tone="warning">{t("runner.multipleHint")}</Badge>}
          </div>
          {lensMode ? (
            <LensText blocks={lensBlocks} label={t("runner.lensLabel")} hint={t("runner.lensHint")} />
          ) : (
            <div className="space-y-3">
              {view.caseText && (
                <div className="rounded-md border border-border bg-surface-muted/60 p-3 text-sm">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{t("runner.caseLabel")}</p>
                  <p className="whitespace-pre-line">{view.caseText}</p>
                </div>
              )}
              <p className="whitespace-pre-line text-base font-semibold text-foreground">{view.prompt}</p>
            </div>
          )}
          {choice ? (
            <div className={cn("grid gap-2", view.options.length > 2 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2")}>
              {view.options.map((o, i) => {
                const on = selected.includes(i);
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => toggle(i)}
                    disabled={busy}
                    aria-pressed={on}
                    className={cn(
                      "flex min-h-12 items-center gap-2 rounded-md border px-3 py-2 text-left text-sm transition-colors",
                      on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface hover:border-primary/50",
                    )}
                  >
                    <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-sm font-bold", on ? "border-primary-foreground" : "border-border")}>
                      {LETTERS[i]}
                    </span>
                    {!lensMode && <span className="min-w-0">{o}</span>}
                  </button>
                );
              })}
            </div>
          ) : (
            <div>
              <label htmlFor="open-answer" className="mb-1 block text-sm font-medium">
                {t("runner.yourAnswer")}
              </label>
              <Textarea
                id="open-answer"
                value={text}
                onChange={(e) => setText(e.target.value.slice(0, 20000))}
                rows={10}
                className="select-text"
                spellCheck={false}
                autoComplete="off"
              />
              <p className="mt-1 text-xs text-muted">
                {t("runner.noPaste")} · {text.length}/20000
              </p>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <Button variant="ghost" size="sm" onClick={finish} disabled={busy}>
              {t("runner.finishEarly")}
            </Button>
            <Button onClick={() => submitAnswer(false)} disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {view.position + 1 === view.total ? t("runner.submitLast") : choice && selected.length === 0 ? t("runner.skip") : t("runner.next")}
            </Button>
          </div>
        </CardBody>
      </Card>
      <p className="mt-3 text-xs text-muted">{t("runner.forwardOnly")}</p>
      </div>
    </div>
  );
}

"use client";

import { Bot, Check, Copy, Loader2, RotateCcw, Send, User } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { askAssistantAction } from "@/app/actions/assistant";
import { useI18n } from "./i18n-provider";
import { RichText } from "./rich-text";
import { Alert, Button, cn } from "./ui";

interface Msg {
  role: "user" | "assistant";
  content: string;
}

const MAX = 4000;
const STUDENT_EXAMPLES = ["explain", "debate", "check", "plan"] as const;
const STAFF_EXAMPLES = ["motions", "caseStudy", "explain", "rubric"] as const;
// Mirrors ASSISTANT_MAX_TURNS on the server: beyond this, older turns are not sent.
const SENT_TURNS = 16;

function CopyButton({ text }: { text: string }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="chamfer-sm inline-flex items-center gap-1 px-1.5 py-0.5 text-xs text-muted hover:bg-surface-muted hover:text-foreground"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          /* clipboard blocked: nothing to do */
        }
      }}
    >
      {done ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      {done ? t("assistant.copied") : t("assistant.copy")}
    </button>
  );
}

export function AssistantChat({ mode, disabled, prefill }: { mode: "student" | "staff"; disabled: boolean; prefill?: string }) {
  const { t, tm } = useI18n();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState(prefill ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [messages.length, pending]);

  const send = () => {
    const text = draft.trim();
    if (!text || pending || disabled || text.length > MAX) return;
    const next: Msg[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setDraft("");
    setError(null);
    start(async () => {
      const res = await askAssistantAction(next);
      if (res.ok) {
        setMessages((m) => [...m, { role: "assistant", content: res.data.reply }]);
      } else {
        // Put the question back so it can be retried or edited.
        setMessages((m) => m.slice(0, -1));
        setDraft(text);
        setError(res.error);
      }
      inputRef.current?.focus();
    });
  };

  const examples = mode === "staff" ? STAFF_EXAMPLES.map((k) => `assistant.staffExamples.${k}`) : STUDENT_EXAMPLES.map((k) => `assistant.studentExamples.${k}`);

  return (
    <div className="chamfer island flex flex-col border border-border bg-surface">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
        <p className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.12em] text-muted">
          <Bot className="size-4 text-foreground" aria-hidden />
          {t("assistant.title")}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={pending || messages.length === 0}
          onClick={() => {
            setMessages([]);
            setError(null);
            inputRef.current?.focus();
          }}
        >
          <RotateCcw className="size-4" aria-hidden />
          {t("assistant.clear")}
        </Button>
      </div>

      <div className="min-h-[18rem] flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:max-h-[60vh]" aria-live="polite" aria-busy={pending}>
        {messages.length === 0 && !pending && (
          <div className="py-6">
            <p className="text-sm text-muted">{t("assistant.empty")}</p>
            <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">{t("assistant.examples")}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {examples.map((k) => (
                <button
                  key={k}
                  type="button"
                  disabled={disabled}
                  className="chamfer-sm border border-border bg-surface-muted/60 px-3 py-1.5 text-left text-sm hover:border-foreground/40 disabled:cursor-not-allowed disabled:opacity-50"
                  onClick={() => {
                    setDraft(tm(`${k}.prompt`));
                    inputRef.current?.focus();
                  }}
                >
                  {tm(`${k}.label`)}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.length > SENT_TURNS && <p className="text-center font-mono text-[11px] text-muted">{t("assistant.trimmed")}</p>}
        {messages.map((m, i) => (
          <div key={i} className={cn("flex gap-3", m.role === "user" && "flex-row-reverse")}>
            <span
              className={cn("chamfer-sm mt-0.5 grid size-8 shrink-0 place-items-center border", m.role === "user" ? "border-border bg-surface-muted" : "border-transparent bg-[var(--signal)] text-[var(--signal-ink)]")}
              aria-hidden
            >
              {m.role === "user" ? <User className="size-4" /> : <Bot className="size-4" />}
            </span>
            <div className={cn("min-w-0 max-w-[85%]", m.role === "user" && "text-right")}>
              <p className="sr-only">{m.role === "user" ? t("assistant.you") : t("assistant.ai")}:</p>
              <div className={cn("chamfer-sm inline-block border px-3.5 py-2.5 text-left text-sm leading-relaxed", m.role === "user" ? "border-border bg-surface-muted whitespace-pre-wrap" : "border-border bg-surface")}>
                {m.role === "user" ? m.content : <RichText text={m.content} />}
              </div>
              {m.role === "assistant" && (
                <div className="mt-1">
                  <CopyButton text={m.content} />
                </div>
              )}
            </div>
          </div>
        ))}
        {pending && (
          <div className="flex items-center gap-3 text-sm text-muted">
            <span className="chamfer-sm grid size-8 place-items-center bg-[var(--signal)] text-[var(--signal-ink)]" aria-hidden>
              <Loader2 className="size-4 animate-spin" />
            </span>
            {t("assistant.sending")}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        {error && (
          <Alert tone="danger" className="mb-3">
            {tm(error)}
          </Alert>
        )}
        <label htmlFor="assistant-input" className="sr-only">
          {t("assistant.placeholder")}
        </label>
        <textarea
          id="assistant-input"
          ref={inputRef}
          value={draft}
          disabled={disabled}
          maxLength={MAX}
          rows={3}
          placeholder={t("assistant.placeholder")}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          className="chamfer-sm block w-full resize-y border border-border bg-background px-3 py-2 text-sm placeholder:text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--signal)] disabled:cursor-not-allowed disabled:opacity-60"
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="font-mono text-[11px] text-muted">{draft.length} / {MAX}</span>
          <Button type="submit" disabled={disabled || pending || draft.trim().length === 0}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}
            {pending ? t("assistant.sending") : t("assistant.send")}
          </Button>
        </div>
      </form>
    </div>
  );
}

"use client";

import { ChevronLeft, ChevronRight, Pause, Play, Quote as QuoteIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { quoteAt, quoteTranslation, tickerOrder, type Quote } from "@/lib/quotes";
import { useI18n } from "./i18n-provider";
import { cn } from "./ui";

const ROTATE_MS = 12_000;

function subscribeMotion(cb: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
function useReducedMotion() {
  return useSyncExternalStore(subscribeMotion, () => window.matchMedia("(prefers-reduced-motion: reduce)").matches, () => false);
}

/** Quotes never show on a running mini-test (its page is /my/tests/<id>). */
export function useQuotesAllowed() {
  const pathname = usePathname() ?? "/";
  return !/^\/my\/tests\/[^/]+/.test(pathname);
}

function LangChip({ lang, className }: { lang: Quote["lang"]; className?: string }) {
  return <span className={cn("inline-block shrink-0 border border-current px-1 font-mono text-[9px] font-semibold uppercase leading-[14px] tracking-[0.1em] opacity-70", className)}>{lang}</span>;
}

function useWho() {
  const { t } = useI18n();
  return (q: Quote) => {
    if (q.author) return q.attributed ? `${q.author} (${t("quotes.attributed")})` : q.author;
    if (q.kind === "proverb") return q.lang === "ru" ? t("quotes.proverbRu") : t("quotes.proverbUz");
    return t("quotes.motivation");
  };
}

/** Slim rotating line right under the header (student pages). */
export function QuoteStrip({ start }: { start: number }) {
  const { t } = useI18n();
  const who = useWho();
  const reduced = useReducedMotion();
  const allowed = useQuotesAllowed();
  const [i, setI] = useState(start);
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const running = !reduced && !paused && !hover;

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setI((x) => x + 1);
    }, ROTATE_MS);
    return () => window.clearInterval(id);
  }, [running]);

  if (!allowed) return null;
  const q = quoteAt(i);
  return (
    <section
      aria-label={t("quotes.label")}
      className="quote-ui island chamfer-sm mt-2 flex min-h-11 items-center gap-2 border border-border bg-surface/85 py-1.5 pl-2 pr-1 backdrop-blur-md sm:gap-3 sm:pl-3"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
    >
      <span className="chamfer-sm flex h-6 w-6 shrink-0 items-center justify-center bg-[var(--signal)] text-[var(--signal-ink)]" aria-hidden="true">
        <QuoteIcon className="h-3.5 w-3.5" />
      </span>
      <p key={q.id} className="quote-in line-clamp-2 min-w-0 flex-1 text-[13px] leading-snug text-foreground sm:line-clamp-1 sm:text-sm" title={q.text}>
        <LangChip lang={q.lang} className="mr-2 align-[1px] text-muted" />
        <span lang={q.lang}>{q.text}</span>
        <span className="ml-2 whitespace-nowrap font-mono text-[11px] text-muted">— {who(q)}</span>
      </p>
      <div className="flex shrink-0 items-center">
        <button type="button" onClick={() => setPaused((p) => !p)} className="chamfer-sm p-1.5 text-muted hover:bg-surface-muted hover:text-foreground" aria-label={paused ? t("quotes.play") : t("quotes.pause")} aria-pressed={paused}>
          {paused ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
        </button>
        <button type="button" onClick={() => setI((x) => x + 1)} className="chamfer-sm p-1.5 text-muted hover:bg-surface-muted hover:text-foreground" aria-label={t("quotes.next")}>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

/** Featured quote with its translation, author, role and source (student home page). */
export function QuoteCard({ start }: { start: number }) {
  const { t, locale } = useI18n();
  const who = useWho();
  const [i, setI] = useState(start);
  const q = quoteAt(i);
  const translation = quoteTranslation(q, locale);
  const role = q.role?.[locale];
  return (
    <section aria-label={t("quotes.today")} className="quote-ui chamfer island ticks relative mb-6 flex overflow-hidden border border-border bg-surface">
      <div className="ink hero flex w-12 shrink-0 justify-center pt-5 sm:w-16" aria-hidden="true">
        <QuoteIcon className="h-6 w-6 text-[var(--signal)]" />
      </div>
      <div key={q.id} className="quote-in min-w-0 flex-1 p-4 sm:p-5">
        <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
          <span>{"// "}{t("quotes.today")}</span>
          <LangChip lang={q.lang} />
        </p>
        <blockquote lang={q.lang} className="mt-2 font-display text-[1.05rem] font-semibold leading-snug text-foreground sm:text-xl">
          “{q.text}”
        </blockquote>
        {translation && (
          <p lang={locale} className="mt-2 text-sm text-muted">
            <span className="sr-only">{t("quotes.translation")}: </span>
            {translation}
          </p>
        )}
        <p className="mt-3 text-sm">
          <span className="font-semibold text-foreground">— {who(q)}</span>
          {role && <span className="text-muted">, {role}</span>}
          {q.source && <span className="mt-0.5 block font-mono text-[11px] text-muted">{q.source}</span>}
        </p>
      </div>
      <div className="flex shrink-0 flex-col justify-center gap-1 border-l border-border p-1.5">
        <button type="button" onClick={() => setI((x) => x - 1)} className="chamfer-sm p-2 text-muted hover:bg-surface-muted hover:text-foreground" aria-label={t("quotes.prev")}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => setI((x) => x + 1)} className="chamfer-sm p-2 text-muted hover:bg-surface-muted hover:text-foreground" aria-label={t("quotes.next")}>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

/** Slow full-width ticker along the bottom of the screen (student pages). */
export function QuoteTicker({ start }: { start: number }) {
  const { t } = useI18n();
  const who = useWho();
  const allowed = useQuotesAllowed();
  const [paused, setPaused] = useState(false);
  const items = useMemo(() => tickerOrder(start), [start]);
  if (!allowed) return null;
  const row = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center" aria-hidden={hidden || undefined}>
      {items.map((q) => (
        <li key={q.id} className="flex items-center gap-2 whitespace-nowrap px-5 text-[13px]">
          <span className="text-[var(--signal)]" aria-hidden="true">
            ◆
          </span>
          <LangChip lang={q.lang} className="text-muted" />
          <span lang={q.lang} className="text-foreground">
            {q.text}
          </span>
          <span className="font-mono text-[11px] text-muted">— {who(q)}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <section aria-label={t("quotes.tickerLabel")} className="quote-ui quote-ticker ink fixed inset-x-0 bottom-0 z-20 flex h-9 items-center border-t border-border bg-[var(--ink-ground)]">
      <div className="ticker relative min-w-0 flex-1 overflow-hidden" data-paused={paused || undefined}>
        <div className="ticker-track flex w-max" style={{ animationDuration: `${items.length * 12}s` }}>
          {row(false)}
          {row(true)}
        </div>
      </div>
      <button type="button" onClick={() => setPaused((p) => !p)} className="flex h-full shrink-0 items-center border-l border-border px-3 text-muted hover:text-foreground" aria-label={paused ? t("quotes.play") : t("quotes.pause")} aria-pressed={paused}>
        {paused ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
      </button>
    </section>
  );
}

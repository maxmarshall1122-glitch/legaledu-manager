"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { CornerDownLeft, Search, type LucideIcon } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { rankCommands } from "@/lib/command-search";
import { useI18n } from "./i18n-provider";
import { cn } from "./ui";

export interface Command {
  id: string;
  label: string;
  /** short tag shown on the right: "Go to", "Action"… */
  group: string;
  icon: LucideIcon;
  keywords?: string;
  run: () => void;
}

/**
 * Command palette (Ctrl/⌘ + K): jump to any section, switch theme or language,
 * or search. A combobox with a listbox, operable with arrows, Enter and Esc.
 */
export function CommandPalette({ open, onOpenChange, commands, onSearch }: { open: boolean; onOpenChange: (open: boolean) => void; commands: Command[]; onSearch: (q: string) => void }) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const items = useMemo(() => {
    const ranked = rankCommands(commands, query);
    const q = query.trim();
    if (q.length >= 2) ranked.push({ id: "search", label: t("palette.searchFor", { q }), group: t("palette.groupSearch"), icon: Search, run: () => onSearch(q) });
    return ranked;
  }, [commands, query, onSearch, t]);
  const current = Math.min(active, Math.max(0, items.length - 1));

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setQuery("");
      setActive(0);
    }
  };
  const run = (c: Command | undefined) => {
    if (!c) return;
    close(false);
    c.run();
  };

  return (
    <Dialog.Root open={open} onOpenChange={close}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#07090c]/60 backdrop-blur-[2px]" />
        <Dialog.Content className="ink chamfer fixed left-1/2 top-[10vh] z-50 w-[min(640px,calc(100vw-1.5rem))] -translate-x-1/2 overflow-hidden border border-border bg-surface shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)]">
          <Dialog.Title className="sr-only">{t("palette.title")}</Dialog.Title>
          <Dialog.Description className="sr-only">{t("palette.help")}</Dialog.Description>
          <div className="flex items-center gap-3 border-b border-border px-4">
            <span className="font-mono text-base font-bold text-[var(--signal)]" aria-hidden="true">
              &gt;
            </span>
            <input
              role="combobox"
              aria-expanded="true"
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={items.length ? `${listId}-${current}` : undefined}
              aria-label={t("palette.placeholder")}
              placeholder={t("palette.placeholder")}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  const n = items.length;
                  if (n) setActive((current + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  run(items[current]);
                }
              }}
              className="h-14 min-w-0 flex-1 bg-transparent font-mono text-sm text-foreground outline-none placeholder:text-muted focus-visible:outline-none"
            />
            <kbd className="kbd hidden sm:inline-block">Esc</kbd>
          </div>
          <ul id={listId} role="listbox" aria-label={t("palette.title")} className="max-h-[52vh] overflow-y-auto p-2">
            {items.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">{t("palette.empty")}</li>}
            {items.map((c, i) => {
              const Icon = c.icon;
              return (
                <li
                  key={c.id}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === current}
                  onMouseMove={() => i !== current && setActive(i)}
                  onClick={() => run(c)}
                  className={cn(
                    "chamfer-sm flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm",
                    i === current ? "bg-[var(--signal)] text-[var(--signal-ink)]" : "text-foreground hover:bg-surface-muted",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{c.label}</span>
                  <span className={cn("font-mono text-[10px] uppercase tracking-[0.12em]", i === current ? "text-[var(--signal-ink)]/70" : "text-muted")}>{c.group}</span>
                  {i === current && <CornerDownLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-4 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-muted" aria-hidden="true">
            <span>
              <kbd className="kbd">↑</kbd> <kbd className="kbd">↓</kbd> {t("palette.keysMove")}
            </span>
            <span>
              <kbd className="kbd">Enter</kbd> {t("palette.keysRun")}
            </span>
            <span>
              <kbd className="kbd">Esc</kbd> {t("palette.keysClose")}
            </span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

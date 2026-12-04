"use client";

import * as Dialog from "@radix-ui/react-dialog";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  Command as CommandIcon,
  FileStack,
  FolderOpen,
  GraduationCap,
  HelpCircle,
  Languages,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  Moon,
  NotebookPen,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  SunMoon,
  Swords,
  Bot,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { setLocaleAction, setThemeAction, signOutAction } from "@/app/actions/session";
import { BrandMark, Wordmark } from "./art/brand";
import { CommandPalette, type Command } from "./command-palette";
import { QuoteStrip, QuoteTicker, useQuotesAllowed } from "./quotes";
import { useI18n } from "./i18n-provider";
import { buttonClass, cn } from "./ui";

const ICONS = {
  dashboard: LayoutDashboard,
  students: Users,
  groups: GraduationCap,
  subjects: BookOpen,
  assignments: NotebookPen,
  submissions: FileStack,
  grading: ClipboardCheck,
  materials: Library,
  reports: BarChart3,
  settings: Settings,
  my: FolderOpen,
  feedback: ClipboardCheck,
  tests: ClipboardList,
  integrity: ShieldCheck,
  guide: HelpCircle,
  debates: Swords,
  assistant: Bot,
} as const;

export interface NavItem {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
}

/* ---------- theme: one source of truth, the class on <html> ---------- */

function subscribeTheme(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => mo.disconnect();
}

function useIsDark(initial: "light" | "dark") {
  return useSyncExternalStore(subscribeTheme, () => document.documentElement.classList.contains("dark"), () => initial === "dark");
}

function toggleTheme() {
  const next = !document.documentElement.classList.contains("dark");
  document.documentElement.classList.toggle("dark", next);
  void setThemeAction(next ? "dark" : "light");
}

const noopSubscribe = () => () => {};
function useIsMac() {
  return useSyncExternalStore(
    noopSubscribe,
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => false,
  );
}

/* ---------- navigation ---------- */

function isActive(href: string, pathname: string) {
  return href === "/my" ? pathname === "/my" || pathname.startsWith("/my/assignments") : pathname === href || pathname.startsWith(`${href}/`);
}

function NavLinks({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname() ?? "";
  return (
    <ul className="space-y-0.5">
      {items.map((item, i) => {
        const Icon = ICONS[item.icon];
        const active = isActive(item.href, pathname);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "chamfer-sm group flex items-center gap-3 px-3 py-2 text-sm font-medium transition-colors",
                active ? "bg-[var(--signal)] text-[var(--signal-ink)]" : "text-muted hover:bg-surface-muted hover:text-foreground",
              )}
            >
              <span className={cn("w-4 font-mono text-[10px] tabular-nums", active ? "text-[var(--signal-ink)]/70" : "text-muted/70")} aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 leading-tight">{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Brand() {
  const { t } = useI18n();
  return (
    <Link href="/" className="flex items-center gap-3 px-4" aria-label={t("app.name")}>
      <BrandMark size={40} className="shrink-0" />
      <span className="min-w-0 leading-tight">
        <Wordmark name={t("app.name")} className="block text-[1.2rem] text-foreground" />
        <span className="mt-0.5 block font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted">{t("app.tagline")}</span>
      </span>
    </Link>
  );
}

function PaletteHint({ onOpen }: { onOpen: () => void }) {
  const { t } = useI18n();
  const mac = useIsMac();
  return (
    <button type="button" onClick={onOpen} className="chamfer-sm mx-3 flex items-center gap-2 border border-border px-3 py-2 text-left text-xs text-muted hover:text-foreground">
      <CommandIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="flex-1">{t("palette.open")}</span>
      <kbd className="kbd" aria-hidden="true">
        {mac ? "⌘K" : "Ctrl K"}
      </kbd>
    </button>
  );
}

function SidebarBody({ nav, onNavigate, onPalette, close }: { nav: NavItem[]; onNavigate?: () => void; onPalette: () => void; close?: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <>
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(232,236,239,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(232,236,239,0.04)_1px,transparent_1px)] bg-[size:24px_24px]" aria-hidden="true" />
      <div className="relative flex items-center justify-between pr-2">
        <Brand />
        {close}
      </div>
      <p className="relative mx-4 mt-5 font-mono text-[10px] uppercase tracking-[0.16em] text-muted/80" aria-hidden="true">
        {"// "}
        {t("nav.mainNavigation")}
      </p>
      <nav aria-label={t("nav.mainNavigation")} className="relative mt-2 flex-1 overflow-y-auto px-2 pb-4">
        <NavLinks items={nav} onNavigate={onNavigate} />
      </nav>
      <div className="relative pb-1">
        <PaletteHint onOpen={onPalette} />
      </div>
    </>
  );
}

export function LanguageSwitcher() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div role="group" aria-label={t("common.languageSwitcher")} className="chamfer-sm inline-flex border border-border bg-surface p-0.5">
      {(["uz", "en"] as const).map((l) => (
        <button
          key={l}
          type="button"
          disabled={pending}
          aria-pressed={locale === l}
          onClick={() =>
            start(async () => {
              await setLocaleAction(l);
              router.refresh();
            })
          }
          className={cn("rounded-[2px] px-2 py-1 font-mono text-[11px] font-semibold uppercase", locale === l ? "bg-foreground text-background" : "text-muted hover:text-foreground")}
        >
          <span aria-hidden="true">{l}</span>
          <span className="sr-only">{l === "uz" ? t("common.uzbek") : t("common.english")}</span>
        </button>
      ))}
    </div>
  );
}

export function ThemeToggle({ initial }: { initial: "light" | "dark" }) {
  const { t } = useI18n();
  const dark = useIsDark(initial);
  return (
    <button type="button" className={buttonClass("ghost", "icon")} aria-label={t("common.toggleTheme")} aria-pressed={dark} onClick={toggleTheme}>
      {dark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}

function SearchBox({ className }: { className?: string }) {
  const { t } = useI18n();
  return (
    <form action="/search" method="get" role="search" className={cn("relative", className)}>
      <label htmlFor="global-search" className="sr-only">
        {t("common.search")}
      </label>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        id="global-search"
        name="q"
        type="search"
        minLength={2}
        maxLength={100}
        placeholder={t("common.searchPlaceholder")}
        className="h-9 w-full rounded-[3px] border border-border bg-surface-muted pl-9 pr-3 text-sm placeholder:text-muted/80 focus:border-primary focus:bg-surface"
      />
    </form>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
}

export function AppShell({
  nav,
  user,
  demo,
  theme,
  quoteStart,
  children,
}: {
  nav: NavItem[];
  user: { name: string; role: string };
  demo: boolean;
  theme: "light" | "dark";
  /** Students: index of the first motivational quote (random per visit). */
  quoteStart?: number;
  children: React.ReactNode;
}) {
  const { t, locale } = useI18n();
  const quotesAllowed = useQuotesAllowed();
  const qs = quotesAllowed ? quoteStart : undefined;
  const router = useRouter();
  const mac = useIsMac();
  const [open, setOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const [, startTransition] = useTransition();

  // Ctrl/⌘ + K opens the command palette (not during a running mini-test).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
        if (document.querySelector(".test-runner")) return;
        e.preventDefault();
        setPalette((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const commands = useMemo<Command[]>(() => {
    const go = t("palette.groupGo");
    const act = t("palette.groupAction");
    const nextLocale = locale === "uz" ? "en" : "uz";
    return [
      ...nav.map((n) => ({ id: `nav:${n.href}`, label: n.label, group: go, icon: ICONS[n.icon], keywords: n.href, run: () => router.push(n.href) })),
      { id: "theme", label: t("palette.toggleTheme"), group: act, icon: SunMoon, keywords: "dark light tema mavzu", run: toggleTheme },
      {
        id: "locale",
        label: nextLocale === "en" ? t("palette.toEnglish") : t("palette.toUzbek"),
        group: act,
        icon: Languages,
        keywords: "language til english ozbek",
        run: () =>
          startTransition(async () => {
            await setLocaleAction(nextLocale);
            router.refresh();
          }),
      },
      { id: "signout", label: t("common.signOut"), group: act, icon: LogOut, keywords: "logout chiqish", run: () => startTransition(() => signOutAction()) },
    ];
  }, [nav, t, locale, router]);
  const onSearch = useCallback((q: string) => router.push(`/search?q=${encodeURIComponent(q)}`), [router]);

  return (
    <div className={cn("app-bg min-h-screen", qs !== undefined && "has-ticker")}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:bg-surface focus:px-3 focus:py-2">
        {t("app.skipToContent")}
      </a>
      {/* Desktop sidebar: a floating ink island */}
      <aside className="sidebar ink chamfer-lg fixed bottom-3 left-3 top-3 z-30 hidden w-60 flex-col overflow-hidden py-5 lg:flex">
        <SidebarBody nav={nav} onPalette={() => setPalette(true)} />
      </aside>

      {/* Mobile drawer */}
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 lg:hidden" />
          <Dialog.Content className="sidebar ink chamfer-lg fixed bottom-2 left-2 top-2 z-50 flex w-72 max-w-[85vw] flex-col overflow-hidden py-5 shadow-xl lg:hidden">
            <Dialog.Title className="sr-only">{t("nav.mainNavigation")}</Dialog.Title>
            <Dialog.Description className="sr-only">{t("nav.mainNavigation")}</Dialog.Description>
            <SidebarBody
              nav={nav}
              onNavigate={() => setOpen(false)}
              onPalette={() => {
                setOpen(false);
                setPalette(true);
              }}
              close={
                <Dialog.Close className={buttonClass("ghost", "icon")} aria-label={t("nav.closeMenu")}>
                  <X className="h-5 w-5" />
                </Dialog.Close>
              }
            />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <CommandPalette open={palette} onOpenChange={setPalette} commands={commands} onSearch={onSearch} />

      <div className="app-main-col lg:pl-[16.25rem]">
        {demo && (
          <div className="mx-3 mt-3 flex overflow-hidden border border-warning/30 bg-warning-soft text-warning chamfer-sm lg:ml-0 lg:mr-6" role="note">
            <span className="hazard w-2.5 shrink-0 opacity-70" aria-hidden="true" />
            <p className="px-3 py-2 text-xs font-medium sm:text-sm">{t("app.demoBanner")}</p>
          </div>
        )}
        <div className="app-header sticky top-0 z-20 px-3 pt-3 lg:pl-0 lg:pr-6">
          <header className="island chamfer flex h-14 items-center gap-2 border border-border bg-surface/85 px-2 backdrop-blur-md sm:gap-3 sm:px-3">
            <button type="button" className={buttonClass("ghost", "icon", "lg:hidden")} onClick={() => setOpen(true)} aria-label={t("nav.openMenu")}>
              <Menu className="h-5 w-5" />
            </button>
            <SearchBox className="min-w-0 max-w-md flex-1" />
            <button type="button" onClick={() => setPalette(true)} className={buttonClass("outline", "sm", "hidden gap-2 text-muted sm:inline-flex")} aria-label={t("palette.open")}>
              <CommandIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-mono text-[11px]" aria-hidden="true">
                {mac ? "⌘K" : "Ctrl K"}
              </span>
            </button>
            <div className="ml-auto flex items-center gap-1 sm:gap-2">
              <LanguageSwitcher />
              <ThemeToggle initial={theme} />
              <Dropdown.Root>
                <Dropdown.Trigger className="chamfer-sm flex items-center gap-2 px-1.5 py-1 hover:bg-surface-muted" aria-label={t("common.signedInAs", { name: user.name })}>
                  <span className="chamfer-sm flex h-8 w-8 items-center justify-center bg-[var(--signal)] font-mono text-xs font-bold text-[var(--signal-ink)]" aria-hidden="true">
                    {initials(user.name)}
                  </span>
                  <span className="hidden text-left text-sm leading-tight md:block">
                    <span className="block max-w-40 truncate font-medium text-foreground">{user.name}</span>
                    <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">{user.role}</span>
                  </span>
                </Dropdown.Trigger>
                <Dropdown.Portal>
                  <Dropdown.Content align="end" sideOffset={6} className="chamfer-sm z-50 min-w-48 border border-border bg-surface p-1 shadow-lg">
                    <Dropdown.Label className="px-2 py-1.5 text-xs text-muted">{t("common.signedInAs", { name: user.name })}</Dropdown.Label>
                    <Dropdown.Separator className="my-1 h-px bg-border" />
                    <Dropdown.Item asChild>
                      <form action={signOutAction}>
                        <button type="submit" className="flex w-full items-center gap-2 px-2 py-1.5 text-sm text-foreground hover:bg-surface-muted">
                          <LogOut className="h-4 w-4" aria-hidden="true" />
                          {t("common.signOut")}
                        </button>
                      </form>
                    </Dropdown.Item>
                  </Dropdown.Content>
                </Dropdown.Portal>
              </Dropdown.Root>
            </div>
          </header>
          {qs !== undefined && <QuoteStrip start={qs + 1} />}
        </div>
        <main id="main" className="mx-auto max-w-7xl px-3 py-6 sm:px-4 sm:py-8 lg:pl-0 lg:pr-6">
          {children}
        </main>
      </div>
      {qs !== undefined && <QuoteTicker start={qs + 2} />}
    </div>
  );
}

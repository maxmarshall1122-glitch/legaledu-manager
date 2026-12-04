import Link from "next/link";
import { forwardRef } from "react";
import { CipherField } from "@/components/art/cipher-field";
import { DecryptText } from "@/components/art/decrypt-text";
import { DitherCover } from "@/components/art/dither-cover";
import { HeroPath } from "@/components/art/hero-path";
import { cn } from "@/lib/cn";
import type { SubjectTheme } from "@/lib/subject-theme";

export { cn };

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline";
type Size = "sm" | "md" | "icon";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-primary-foreground hover:bg-primary-hover shadow-sm",
  secondary: "bg-primary-soft text-primary hover:brightness-95 dark:hover:brightness-125",
  outline: "border border-border bg-surface text-foreground hover:bg-surface-muted",
  ghost: "text-foreground hover:bg-surface-muted",
  danger: "bg-danger text-danger-foreground hover:brightness-110 shadow-sm",
};
const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-sm gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  icon: "h-9 w-9 justify-center",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(
    "chamfer-sm inline-flex items-center font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap",
    variants[variant],
    sizes[size],
    className,
  );
}

export const Button = forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }>(
  function Button({ variant = "primary", size = "md", className, type = "button", ...props }, ref) {
    return <button ref={ref} type={type} className={buttonClass(variant, size, className)} {...props} />;
  },
);

export function LinkButton({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
  ...rest
}: { href: string; variant?: Variant; size?: Size; className?: string; children: React.ReactNode } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...rest}>
      {children}
    </Link>
  );
}

const fieldBase =
  "w-full rounded-[3px] border border-border bg-surface px-3 text-sm text-foreground placeholder:text-muted/70 focus:border-primary disabled:opacity-60 aria-[invalid=true]:border-danger";

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={cn(fieldBase, "h-10", className)} {...p} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...p }, ref) {
  return <textarea ref={ref} className={cn(fieldBase, "py-2 min-h-24", className)} {...p} />;
});

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, ...p }, ref) {
  return <select ref={ref} className={cn(fieldBase, "h-10 pr-8", className)} {...p} />;
});

export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-foreground">
        {label}
        {required && (
          <span className="text-danger" aria-hidden="true">
            {" "}
            *
          </span>
        )}
      </label>
      {children}
      {hint && !error && (
        <p id={htmlFor ? `${htmlFor}-hint` : undefined} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={htmlFor ? `${htmlFor}-error` : undefined} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function Card({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("chamfer ticks island border border-border bg-surface", className)} {...p}>
      {children}
    </div>
  );
}

export function CardHeader({ title, description, actions, className }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4", className)}>
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 font-display text-[0.98rem] font-semibold leading-snug text-foreground">
          <span className="h-1.5 w-1.5 shrink-0 bg-primary" aria-hidden="true" />
          <span className="min-w-0">{title}</span>
        </h2>
        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardBody({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("p-5", className)}>{children}</div>;
}

/**
 * Page title band: an ink panel with a live cipher field (cyber-law terms
 * decrypt under the pointer), a terminal-style location line and, on subject
 * pages, the subject's generative cover. Colour tokens are re-scoped inside
 * `.ink.hero`, so buttons and badges passed as actions restyle themselves
 * (primary actions turn lime with ink text).
 */
export function PageHeader({
  title,
  description,
  actions,
  back,
  art,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  back?: { href: string; label: string };
  art?: SubjectTheme;
}) {
  return (
    <header className="ink hero chamfer-lg relative mb-6 overflow-hidden px-5 pb-7 pt-5 sm:px-8 sm:pb-8 sm:pt-6">
      <CipherField
        termsFrom={art ? 0.3 : 0.45}
        className="cipher-field pointer-events-none absolute inset-0 h-full w-full opacity-50 [mask-image:linear-gradient(90deg,transparent_0%,rgba(0,0,0,0.45)_38%,#000_72%)] sm:opacity-100"
      />
      {art && (
        <DitherCover
          theme={art}
          seed={title}
          className="no-print absolute inset-y-0 right-0 hidden w-[34%] max-w-[380px] [mask-image:linear-gradient(90deg,transparent_0%,#000_28%)] md:block"
        />
      )}
      <div className="relative min-w-0 sm:max-w-[64%]">
        <div className="mb-3 flex min-w-0 items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
          {back ? (
            <Link href={back.href} className="inline-flex items-center gap-1 normal-case tracking-normal hover:text-foreground sm:text-[13px]">
              ← {back.label}
            </Link>
          ) : (
            <HeroPath />
          )}
        </div>
        <h1 aria-label={title} className="font-display text-[1.6rem] font-bold leading-[1.15] text-foreground sm:text-[2.15rem]">
          <DecryptText key={title} text={title} />
        </h1>
        {description && <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted sm:text-[0.95rem]">{description}</p>}
        {actions && <div className="mt-5 flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <span className="absolute bottom-0 left-5 h-[3px] w-20 bg-[var(--signal)] sm:left-8" aria-hidden="true" />
    </header>
  );
}

type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "primary";
const tones: Record<Tone, string> = {
  neutral: "bg-surface-muted text-muted border-border",
  info: "bg-info-soft text-info border-transparent",
  success: "bg-success-soft text-success border-transparent",
  warning: "bg-warning-soft text-warning border-transparent",
  danger: "bg-danger-soft text-danger border-transparent",
  primary: "bg-primary-soft text-primary border-transparent",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-[3px] border px-1.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] whitespace-nowrap", tones[tone], className)}>{children}</span>;
}

export const WORK_STATUS_TONE: Record<string, Tone> = {
  not_assigned: "neutral",
  assigned: "neutral",
  submitted: "info",
  under_review: "primary",
  revision_required: "warning",
  resubmitted: "info",
  graded: "success",
  completed: "success",
  draft: "neutral",
  published: "success",
  archived: "warning",
  pending: "warning",
  approved: "success",
  edited: "info",
  rejected: "danger",
};

export function Table({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">{children}</table>
    </div>
  );
}
export function Th({ children, className, ...p }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th scope="col" className={cn("border-b border-border bg-surface-muted px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-muted", className)} {...p}>
      {children}
    </th>
  );
}
export function Td({ children, className, ...p }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td className={cn("border-b border-border px-4 py-3 align-top", className)} {...p}>
      {children}
    </td>
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: React.ReactNode; title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {icon && (
        <div className="chamfer ticks relative mb-4 flex h-16 w-16 items-center justify-center border border-border bg-primary-soft text-primary [&_svg]:h-7 [&_svg]:w-7" aria-hidden="true">
          {icon}
        </div>
      )}
      <p className="font-medium text-foreground">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Alert({ tone = "info", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("chamfer-sm border px-4 py-3 text-sm", tones[tone], className)}>
      {children}
    </div>
  );
}

/** Accent pairs for stat tiles: lime is only ever a fill under ink. */
const STAT_ACCENTS = [
  { tile: "bg-primary-soft text-primary", bar: "var(--primary)" },
  { tile: "bg-[var(--signal)] text-[var(--signal-ink)]", bar: "var(--signal)" },
  { tile: "bg-foreground text-background", bar: "var(--foreground)" },
  { tile: "bg-surface-muted text-foreground", bar: "var(--muted)" },
];

function accentFor(label: string) {
  let h = 0;
  for (const ch of label) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return STAT_ACCENTS[h % STAT_ACCENTS.length];
}

export function StatCard({ label, value, hint, icon, href }: { label: string; value: React.ReactNode; hint?: string; icon?: React.ReactNode; href?: string }) {
  const accent = accentFor(label);
  const inner = (
    <Card className={cn("relative h-full overflow-hidden p-4", href && "transition-[border-color,transform] hover:-translate-y-0.5 hover:border-primary/50")}>
      <div className="flex items-start justify-between gap-2">
        <p className="font-mono text-[11px] font-semibold uppercase leading-snug tracking-[0.12em] text-muted">{label}</p>
        {icon && (
          <span className={cn("chamfer-sm flex h-8 w-8 shrink-0 items-center justify-center [&_svg]:h-4 [&_svg]:w-4", accent.tile)} aria-hidden="true">
            {icon}
          </span>
        )}
      </div>
      <p className="mt-3 font-display text-[2rem] font-bold leading-none tabular-nums text-foreground">{value}</p>
      {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
      <span className="absolute bottom-0 left-0 h-[3px] w-1/3" style={{ background: accent.bar }} aria-hidden="true" />
    </Card>
  );
  return href ? (
    <Link href={href} className="chamfer block">
      {inner}
    </Link>
  ) : (
    inner
  );
}

export function DescriptionList({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map((i) => (
        <div key={i.label} className="min-w-0">
          <dt className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{i.label}</dt>
          <dd className="mt-0.5 break-words text-sm text-foreground">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

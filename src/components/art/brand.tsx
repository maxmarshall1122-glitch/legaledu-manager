import { cn } from "@/lib/cn";

/** Ink tile with bevelled corners: the CodeCourt silhouette. */
export const LOGO_TILE = "M0 0H38L48 10V48H10L0 38Z";

/**
 * Logo: a keyhole (security) between two square brackets (code, and the
 * brackets of a legal citation) on a bevelled ink tile.
 */
export function BrandMark({ className, size = 40 }: { className?: string; size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={className} aria-hidden="true" focusable="false">
      <path d={LOGO_TILE} fill="#0b0e13" />
      <path d={LOGO_TILE} fill="none" stroke="#c4f542" strokeOpacity="0.35" strokeWidth="1" />
      <g fill="none" stroke="#c4f542" strokeWidth="3" strokeLinecap="square">
        <path d="M16 12.5H11.5V35.5H16" />
        <path d="M32 12.5H36.5V35.5H32" />
      </g>
      <circle cx="24" cy="20.5" r="4.6" fill="#c4f542" />
      <path d="M21.6 23.2H26.4L28 33H20Z" fill="#c4f542" />
    </svg>
  );
}

/** Index where the second word of a CamelCase name starts ("CodeCourt" → 4), or -1. */
export function wordmarkSplit(name: string): number {
  for (let i = name.length - 1; i > 0; i--) if (/\p{Lu}/u.test(name[i]) && /\p{Ll}/u.test(name[i - 1])) return i;
  return -1;
}

/** "Code" + "Court", the second half in the signal colour. */
export function Wordmark({ name, className, accentClassName }: { name: string; className?: string; accentClassName?: string }) {
  const i = wordmarkSplit(name);
  if (i <= 0) return <span className={cn("font-display font-bold", className)}>{name}</span>;
  return (
    <span className={cn("font-display font-bold", className)}>
      {name.slice(0, i)}
      <span className={accentClassName ?? "text-[var(--signal)]"}>{name.slice(i)}</span>
    </span>
  );
}

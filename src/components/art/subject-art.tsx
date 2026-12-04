import { BookOpen, Coins, FingerprintPattern, Gavel, Landmark, Languages, LockKeyhole, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import type { SubjectTheme } from "@/lib/subject-theme";
import { COVER } from "./dither";
import { DitherCover } from "./dither-cover";

/**
 * Subject artwork: every subject area has its own generative 1-bit cover
 * (see dither.ts) and a small emblem for lists. No image files and no external
 * requests. No hooks here: usable from server and client components.
 */
export const THEME_ICON: Record<SubjectTheme, LucideIcon> = {
  cyber: LockKeyhole,
  finance: Coins,
  criminal: FingerprintPattern,
  admin: Landmark,
  judicial: Gavel,
  english: Languages,
  generic: BookOpen,
};

/** Cover band for cards. `compact` suits narrow, near-square slots. */
export function SubjectBanner({ theme, label, compact, seed, className }: { theme: SubjectTheme; label?: string; compact?: boolean; seed?: string; className?: string }) {
  return (
    <div className={cn("relative overflow-hidden", className)} aria-hidden="true">
      <DitherCover theme={theme} seed={seed ?? label ?? ""} pixel={compact ? 2 : 3} motifScale={compact ? 0.62 : 0.7} className="absolute inset-0" />
      {label && (
        <span className="absolute bottom-2.5 left-3 bg-black/70 px-1.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em]" style={{ color: COVER[theme].dot }}>
          {label}
        </span>
      )}
    </div>
  );
}

/** Small bevelled tile with the subject's symbol, for lists. */
export function SubjectEmblem({ theme, size = 36, className }: { theme: SubjectTheme; size?: number; className?: string }) {
  const Icon = THEME_ICON[theme];
  const { ink, dot } = COVER[theme];
  return (
    <span className={cn("chamfer-sm inline-flex shrink-0 items-center justify-center", className)} style={{ width: size, height: size, background: ink, boxShadow: `inset 0 0 0 1px ${dot}55` }} aria-hidden="true">
      <Icon style={{ width: size * 0.5, height: size * 0.5, color: dot }} strokeWidth={1.8} />
    </span>
  );
}

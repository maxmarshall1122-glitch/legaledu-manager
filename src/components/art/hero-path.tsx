"use client";

import { usePathname } from "next/navigation";

/** Shortens ids in a path so it reads like a terminal prompt: /assignments/3f2a… */
export function promptPath(pathname: string): string {
  const parts = pathname
    .split("/")
    .filter(Boolean)
    .map((p) => (/^[0-9a-f-]{16,}$/i.test(p) ? `${p.slice(0, 4)}…` : decodeURIComponent(p)));
  return `~/${parts.join("/")}`;
}

/** Decorative terminal-style location line for the page header. */
export function HeroPath() {
  const pathname = usePathname() ?? "/";
  return (
    <span className="caret truncate" aria-hidden="true">
      <span className="text-[var(--signal)]">codecourt</span>
      <span className="opacity-60">:</span>
      {promptPath(pathname)}
    </span>
  );
}

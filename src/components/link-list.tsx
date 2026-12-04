import { Code2, ExternalLink, FileText, HardDrive, LayoutGrid, Link2, PenTool, Play, Presentation, TriangleAlert, type LucideIcon } from "lucide-react";
import type { Translator } from "@/i18n";
import { PROVIDER_LABEL, type LinkProvider } from "@/lib/links";
import type { SubmissionLink } from "@/lib/types";

const ICON: Record<LinkProvider, LucideIcon> = {
  canva: Presentation,
  google_slides: Presentation,
  prezi: Presentation,
  gamma: Presentation,
  google_docs: FileText,
  google_drive: HardDrive,
  onedrive: HardDrive,
  dropbox: HardDrive,
  figma: PenTool,
  miro: LayoutGrid,
  youtube: Play,
  github: Code2,
  other: Link2,
};

function hostOf(url: string) {
  try {
    const u = new URL(url);
    return { host: u.hostname.replace(/^www\./, ""), path: u.pathname.length > 1 ? u.pathname : "" };
  } catch {
    return { host: url, path: "" };
  }
}

/**
 * Links of one submission version (Canva, Google Slides…). They open in a new
 * tab without passing the referrer; the server never fetches or embeds them.
 */
export function LinkList({ t, links }: { t: Translator; links: SubmissionLink[] }) {
  if (links.length === 0) return null;
  return (
    <ul className="divide-y divide-border rounded-md border border-border">
      {links.map((l) => {
        const provider = (l.provider in ICON ? l.provider : "other") as LinkProvider;
        const Icon = ICON[provider];
        const { host, path } = hostOf(l.url);
        const label = PROVIDER_LABEL[provider] || host;
        return (
          <li key={l.id} className="flex items-center gap-3 px-3 py-2 text-sm">
            <span className="chamfer-sm flex h-8 w-8 shrink-0 items-center justify-center bg-primary-soft text-primary" aria-hidden="true">
              <Icon className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer" className="inline-flex max-w-full items-center gap-1 font-medium text-primary hover:underline">
                <span className="truncate">{l.title || label}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="sr-only">({t("links.opensNewTab")})</span>
              </a>
              <span className="block truncate font-mono text-[11px] text-muted">
                {label !== host && <span className="mr-1.5 font-sans font-medium text-foreground/80">{label}</span>}
                {host}
                {path}
              </span>
            </span>
            {provider === "other" && (
              <span className="inline-flex shrink-0 items-center gap-1 text-xs text-warning" title={t("links.unknownHint")}>
                <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
                {t("links.unknown")}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

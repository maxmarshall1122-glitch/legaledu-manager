/**
 * Links students attach to a submission instead of (or next to) files: a
 * Canva design, Google Slides, a Prezi, a video… Validated on the server.
 * The server never fetches these URLs (no previews, no iframes), so a link
 * cannot be used to make the server call an internal address; it is only
 * shown to the lecturer as an outbound link with rel="noopener noreferrer".
 */
export const LINK_PROVIDERS = [
  "canva",
  "google_slides",
  "google_docs",
  "google_drive",
  "prezi",
  "gamma",
  "figma",
  "miro",
  "onedrive",
  "dropbox",
  "youtube",
  "github",
  "other",
] as const;
export type LinkProvider = (typeof LINK_PROVIDERS)[number];

export const PROVIDER_LABEL: Record<LinkProvider, string> = {
  canva: "Canva",
  google_slides: "Google Slides",
  google_docs: "Google Docs",
  google_drive: "Google Drive",
  prezi: "Prezi",
  gamma: "Gamma",
  figma: "Figma",
  miro: "Miro",
  onedrive: "OneDrive / SharePoint",
  dropbox: "Dropbox",
  youtube: "YouTube",
  github: "GitHub",
  other: "",
};

export const MAX_LINKS = 5;
export const MAX_URL_LENGTH = 2048;
export const MAX_LINK_TITLE = 120;

const under = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

export function detectProvider(u: URL): LinkProvider {
  const h = u.hostname.toLowerCase();
  if (under(h, "canva.com") || under(h, "canva.link")) return "canva";
  if (h === "docs.google.com") {
    if (u.pathname.startsWith("/presentation")) return "google_slides";
    return "google_docs";
  }
  if (h === "drive.google.com") return "google_drive";
  if (under(h, "prezi.com")) return "prezi";
  if (under(h, "gamma.app")) return "gamma";
  if (under(h, "figma.com")) return "figma";
  if (under(h, "miro.com")) return "miro";
  if (under(h, "onedrive.live.com") || h === "1drv.ms" || under(h, "sharepoint.com")) return "onedrive";
  if (under(h, "dropbox.com")) return "dropbox";
  if (under(h, "youtube.com") || h === "youtu.be") return "youtube";
  if (h === "github.com" || under(h, "github.io")) return "github";
  return "other";
}

export type LinkCheck = { ok: true; url: string; host: string; provider: LinkProvider; title: string | null } | { ok: false; error: string };

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;
const LOCAL_SUFFIXES = [".local", ".localhost", ".internal", ".lan", ".home", ".corp", ".intranet"];

/** Checks one link (https only, a public-looking host name, no credentials). */
export function checkLink(rawUrl: string, rawTitle?: string | null): LinkCheck {
  const raw = rawUrl.trim();
  const fail = (key: string): LinkCheck => ({ ok: false, error: `${key}|${JSON.stringify({ url: raw.slice(0, 80) })}` });
  if (!raw) return fail("validation.linkInvalid");
  if (raw.length > MAX_URL_LENGTH) return fail("validation.linkTooLong");
  if (/[\u0000- \u007f]/.test(raw)) return fail("validation.linkInvalid");
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return fail("validation.linkInvalid");
  }
  if (u.protocol !== "https:") return fail("validation.linkHttps");
  if (u.username || u.password) return fail("validation.linkInvalid");
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!host.includes(".") || host.startsWith("[") || IPV4.test(host) || host === "localhost" || LOCAL_SUFFIXES.some((s) => host.endsWith(s))) {
    return fail("validation.linkHost");
  }
  if (u.port && u.port !== "443") return fail("validation.linkHost");
  const title = (rawTitle ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, MAX_LINK_TITLE);
  return { ok: true, url: u.href, host, provider: detectProvider(u), title: title || null };
}

/** Checks a whole list: at most MAX_LINKS, no duplicates, every entry valid. */
export function checkLinks(entries: { url: string; title?: string | null }[]): { ok: true; links: Extract<LinkCheck, { ok: true }>[] } | { ok: false; error: string } {
  const filled = entries.filter((e) => e.url.trim() !== "");
  if (filled.length > MAX_LINKS) return { ok: false, error: `validation.tooManyLinks|${JSON.stringify({ n: MAX_LINKS })}` };
  const out: Extract<LinkCheck, { ok: true }>[] = [];
  for (const e of filled) {
    const r = checkLink(e.url, e.title);
    if (!r.ok) return r;
    if (out.some((x) => x.url === r.url)) continue;
    out.push(r);
  }
  return { ok: true, links: out };
}

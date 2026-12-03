/**
 * Email-domain allow-list for Google sign-in (ALLOWED_EMAIL_DOMAINS, e.g.
 * "tsul.uz, student.tsul.uz"). Pure functions, shared by server code and tests.
 * Subdomains of an allowed domain are accepted.
 */
export function parseDomainList(raw: string | undefined | null): string[] {
  return [
    ...new Set(
      (raw ?? "")
        .split(/[\s,;]+/)
        .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
        .filter((d) => /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(d)),
    ),
  ];
}

export function emailDomainAllowed(email: string | null | undefined, domains: string[]): boolean {
  if (domains.length === 0) return true;
  const e = (email ?? "").trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at < 1 || at === e.length - 1) return false;
  const domain = e.slice(at + 1);
  return domains.some((d) => domain === d || domain.endsWith(`.${d}`));
}

/**
 * Picks an illustration theme for a subject from its code and names, so every
 * subject (including ones the lecturer adds later) gets its own artwork. Pure:
 * no data leaves the function and nothing is stored.
 */
export const SUBJECT_THEMES = ["cyber", "finance", "criminal", "admin", "judicial", "english", "generic"] as const;
export type SubjectTheme = (typeof SUBJECT_THEMES)[number];

const RULES: [SubjectTheme, RegExp][] = [
  ["cyber", /cyber|kiber|информ|axborot|information|digital|raqamli|\bit\b|computer|kompyuter/],
  ["finance", /\bfin|moliya|financ|tax|soliq|bank|budget|byudjet|valyuta|currency|iqtisod|econom/],
  ["criminal", /crim|jinoyat|kriminal|penal|криминал|уголов/],
  ["admin", /admin|maʼmuriy|ma'muriy|maʻmuriy|mamuriy|административ|davlat boshqaruv|public administration/],
  ["judicial", /judic|\bsud|court|protsess|process|procedur|konstitut|constitution/],
  ["english", /\beng|ingliz|english|language|\btil\b|tili|lingv|linguist/],
];

export function subjectTheme(subject: { code?: string | null; name_en?: string | null; name_uz?: string | null } | null | undefined): SubjectTheme {
  if (!subject) return "generic";
  const hay = `${subject.code ?? ""} ${subject.name_en ?? ""} ${subject.name_uz ?? ""}`.toLowerCase().replace(/[’`ʼʻ‘]/g, "ʼ");
  for (const [theme, re] of RULES) if (re.test(hay)) return theme;
  return "generic";
}

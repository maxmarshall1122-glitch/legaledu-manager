/**
 * Matching for the command palette. Case-, accent- and apostrophe-insensitive,
 * so "oqituvchi", "o'qituvchi" and "oʻqituvchi" all find the same item.
 */
export function normalizeQuery(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’‘`ʼʻ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** 0 = no match; a word prefix beats a substring, which beats a compact subsequence. */
export function scoreMatch(query: string, text: string): number {
  const q = normalizeQuery(query);
  const t = normalizeQuery(text);
  if (!q) return 1;
  if (t.startsWith(q)) return 100;
  if (t.split(/[\s/:-]+/).some((w) => w.startsWith(q))) return 80;
  const at = t.indexOf(q);
  if (at >= 0) return 60 - Math.min(at, 50) * 0.1;
  // a compact subsequence ("tlb" in "talabalar"), not letters scattered over the whole label
  let j = 0;
  let first = -1;
  for (let i = 0; i < t.length; i++) {
    if (t[i] !== q[j]) continue;
    if (j === 0) first = i;
    if (++j === q.length) return i - first < q.length * 2.5 ? 30 : 0;
  }
  return 0;
}

/** Items that match, best first; ties keep their original order. */
export function rankCommands<T extends { label: string; keywords?: string }>(items: T[], query: string): T[] {
  return items
    .map((item, i) => ({ item, i, s: Math.max(scoreMatch(query, item.label), item.keywords ? scoreMatch(query, item.keywords) * 0.9 : 0) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.item);
}

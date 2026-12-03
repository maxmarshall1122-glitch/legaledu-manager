/**
 * Text similarity between submissions using MinHash over word 5-shingles.
 * A signature is computed once per uploaded file; comparing two signatures
 * estimates the Jaccard similarity of their texts. Results are *indicators*
 * for the lecturer to review — never an automatic plagiarism verdict.
 */
export const SHINGLE_WORDS = 5;
export const SIGNATURE_SIZE = 64;
export const DEFAULT_SIMILARITY_THRESHOLD = 0.5;

// 64 fixed seeds (deterministic, so stored signatures stay comparable forever).
const SEEDS: number[] = Array.from({ length: SIGNATURE_SIZE }, (_, i) => fmix32((i + 1) * 0x9e3779b1));

function fmix32(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Lower-cases, unifies Uzbek apostrophes and keeps letters/digits (Latin and Cyrillic). */
export function normalizeWords(text: string): string[] {
  return text
    .toLocaleLowerCase()
    .replace(/[ʻʼ‘’`']/g, "'")
    .replace(/[^\p{L}\p{N}']+/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 0);
}

export function computeFingerprint(text: string): { signature: number[]; words: number } | null {
  const words = normalizeWords(text);
  if (words.length < SHINGLE_WORDS) return null;
  const sig = new Array<number>(SIGNATURE_SIZE).fill(0xffffffff);
  for (let i = 0; i + SHINGLE_WORDS <= words.length; i++) {
    const base = fnv1a(words.slice(i, i + SHINGLE_WORDS).join(" "));
    for (let k = 0; k < SIGNATURE_SIZE; k++) {
      const h = fmix32(base ^ SEEDS[k]);
      if (h < sig[k]) sig[k] = h;
    }
  }
  return { signature: sig, words: words.length };
}

/** Estimated Jaccard similarity in [0, 1]. */
export function estimateSimilarity(a: number[] | null | undefined, b: number[] | null | undefined): number {
  if (!a || !b || a.length !== b.length || a.length === 0) return 0;
  let same = 0;
  for (let i = 0; i < a.length; i++) if (a[i] === b[i]) same++;
  return same / a.length;
}

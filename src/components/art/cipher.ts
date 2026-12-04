/**
 * Data for the cipher field: the cyber-law terms hidden in the glyph grid and
 * a pure, deterministic layout of them. Terms are written in capitals with the
 * proper Uzbek modifier letters (ʻ U+02BB, ʼ U+02BC).
 */
export const CIPHER_TERMS: Record<"uz" | "en", string[]> = {
  uz: [
    "SHAXSGA DOIR MAʼLUMOT",
    "ELEKTRON IMZO",
    "RAQAMLI DALIL",
    "KIBERXAVFSIZLIK",
    "AXBOROT ERKINLIGI",
    "MAXFIYLIK",
    "ROZILIK",
    "SHIFRLASH",
    "KIBERJINOYAT",
    "INTELLEKTUAL MULK",
    "ELEKTRON TIJORAT",
    "AUDIT IZI",
    "DOMEN NOMI",
    "AQLLI SHARTNOMA",
    "ODIL SUDLOV",
    "QONUN",
    "HUQUQ",
    "§ 1",
  ],
  en: [
    "PERSONAL DATA",
    "E-SIGNATURE",
    "DIGITAL EVIDENCE",
    "CYBERSECURITY",
    "FREEDOM OF INFORMATION",
    "PRIVACY",
    "CONSENT",
    "ENCRYPTION",
    "CYBERCRIME",
    "INTELLECTUAL PROPERTY",
    "E-COMMERCE",
    "AUDIT TRAIL",
    "DOMAIN NAME",
    "SMART CONTRACT",
    "DUE PROCESS",
    "LAW",
    "RIGHTS",
    "§ 1",
  ],
};

/** Glyphs the field scrambles through. */
export const CIPHER_GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789§#%&*+=<>/{}[]:;$";

/** Deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Places terms on a cols × rows grid: at most one term per row, never
 * overlapping the edges, skipping rows at random so the field stays airy.
 * Returns the hidden character for every cell ("" where there is none).
 */
export function layoutTerms(cols: number, rows: number, terms: string[], seed: number, minCol = 0): string[] {
  const out = new Array<string>(cols * rows).fill("");
  const rand = rng(seed);
  for (let r = 0; r < rows; r++) {
    if (rand() < 0.35) continue;
    const word = Array.from(terms[Math.floor(rand() * terms.length)]);
    const free = cols - minCol - word.length;
    if (free < 0) continue;
    const start = minCol + Math.floor(rand() * (free + 1));
    word.forEach((ch, i) => {
      if (ch !== " ") out[r * cols + start + i] = ch;
    });
  }
  return out;
}

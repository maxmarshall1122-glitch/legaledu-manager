import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CIPHER_GLYPHS, CIPHER_TERMS, layoutTerms } from "@/components/art/cipher";
import { BAYER8, COVER, ditherLevel, fieldValue, hash } from "@/components/art/dither";
import { wordmarkSplit } from "@/components/art/brand";
import { promptPath } from "@/components/art/hero-path";
import { MOTIFS } from "@/components/art/motifs";
import { rankCommands, scoreMatch } from "@/lib/command-search";
import { DEFAULT_SUBJECTS } from "@/lib/demo/subjects";
import { SUBJECT_THEMES, subjectTheme } from "@/lib/subject-theme";
import { dictionaries } from "@/i18n";

/* ---------- WCAG 2.2 contrast of the design tokens ---------- */

const css = fs.readFileSync(path.join(__dirname, "../src/app/globals.css"), "utf8");

function tokens(selector: string): Record<string, string> {
  const at = css.indexOf(selector);
  expect(at, `selector ${selector} in globals.css`).toBeGreaterThanOrEqual(0);
  const body = css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)].map((m) => [m[1], m[2]]));
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT_PAIRS: [string, string][] = [
  ["foreground", "background"],
  ["foreground", "surface"],
  ["muted", "background"],
  ["muted", "surface"],
  ["muted", "surface-muted"],
  ["primary", "surface"],
  ["primary", "background"],
  ["primary-foreground", "primary"],
  ["primary", "primary-soft"],
  ["danger", "danger-soft"],
  ["danger-foreground", "danger"],
  ["danger", "surface"],
  ["success", "success-soft"],
  ["warning", "warning-soft"],
  ["info", "info-soft"],
];
const GRAPHIC_PAIRS: [string, string][] = [
  ["chart-1", "surface"],
  ["chart-2", "surface"],
  ["ring", "background"],
];

describe("design tokens meet WCAG AA contrast", () => {
  const themes = { light: tokens(":root {"), dark: tokens(".dark,\n.ink {") };
  for (const [name, t] of Object.entries(themes)) {
    it(`${name}: text pairs reach 4.5:1 and graphics 3:1`, () => {
      for (const [a, b] of TEXT_PAIRS) expect(contrast(t[a], t[b]), `${a} on ${b}`).toBeGreaterThanOrEqual(4.5);
      for (const [a, b] of GRAPHIC_PAIRS) expect(contrast(t[a], t[b]), `${a} on ${b}`).toBeGreaterThanOrEqual(3);
    });
  }

  it("lime is only used under ink text, and the ink panels stay readable", () => {
    const light = themes.light;
    const hero = tokens(".hero {");
    const ink = themes.dark["ink-ground"];
    expect(contrast(light["signal-ink"], light.signal)).toBeGreaterThanOrEqual(7);
    expect(contrast(hero.primary, ink)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(hero["primary-foreground"], hero.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(themes.dark.muted, ink)).toBeGreaterThanOrEqual(4.5);
    // lime as text on the light paper would fail; the palette must not offer it as a text colour there
    expect(contrast(light.signal, light.surface)).toBeLessThan(3);
    expect(light.primary).not.toBe(light.signal);
  });

  it("each subject cover keeps its motif and dots visible on its ground", () => {
    for (const theme of SUBJECT_THEMES) {
      const c = COVER[theme];
      expect(contrast(c.dot, c.ink), theme).toBeGreaterThanOrEqual(3);
      expect(contrast(c.core, c.ink), theme).toBeGreaterThanOrEqual(7);
      expect(MOTIFS[c.motif], theme).toBeDefined();
    }
  });
});

/* ---------- subject themes ---------- */

describe("subject artwork", () => {
  it("gives each predefined subject its own theme", () => {
    const themes = Object.fromEntries(DEFAULT_SUBJECTS.map((s) => [s.code, subjectTheme(s)]));
    expect(themes).toEqual({ CYBER: "cyber", "LEGAL-ENG": "english", JUDICIAL: "judicial", ADMIN: "admin", FIN: "finance", CRIM: "criminal" });
  });

  it("recognises subjects a lecturer adds later, in Uzbek or English, and falls back to a generic cover", () => {
    expect(subjectTheme({ code: "S-101", name_uz: "Soliq huquqi", name_en: null })).toBe("finance");
    expect(subjectTheme({ code: "X1", name_uz: "Jinoyat-protsessual huquqi", name_en: "" })).toBe("criminal");
    expect(subjectTheme({ code: "K2", name_uz: "Konstitutsiyaviy huquq", name_en: "Constitutional Law" })).toBe("judicial");
    expect(subjectTheme({ code: "M3", name_uz: "Maʻmuriy jarayon", name_en: null })).toBe("admin");
    expect(subjectTheme({ code: "H9", name_uz: "Oila huquqi", name_en: "Family Law" })).toBe("generic");
    expect(subjectTheme(null)).toBe("generic");
  });
});

/* ---------- dithered covers ---------- */

describe("1-bit dithered covers", () => {
  it("uses a proper 8×8 Bayer matrix (64 distinct thresholds in (0, 1))", () => {
    expect(BAYER8).toHaveLength(64);
    expect(new Set(BAYER8).size).toBe(64);
    expect(Math.min(...BAYER8)).toBeGreaterThan(0);
    expect(Math.max(...BAYER8)).toBeLessThan(1);
    // neighbours differ a lot: that is what makes ordered dithering look even
    expect(Math.abs(BAYER8[0] - BAYER8[1])).toBeGreaterThan(0.4);
  });

  it("lights more pixels where the field is denser, and the motif line always wins", () => {
    const lit = (v: number) => {
      let n = 0;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) n += ditherLevel(v, 0, 0, x, y) === 1 ? 1 : 0;
      return n;
    };
    expect(lit(0)).toBe(0);
    expect(lit(0.3)).toBeLessThan(lit(0.6));
    expect(lit(0.6)).toBeLessThan(lit(1));
    expect(ditherLevel(0, 0, 1, 3, 3)).toBe(2);
  });

  it("is deterministic and stays within 0..1 for every theme", () => {
    expect(hash("CYBER")).toBe(hash("CYBER"));
    expect(hash("CYBER")).not.toBe(hash("FIN"));
    for (const theme of SUBJECT_THEMES)
      for (let i = 0; i < 200; i++) {
        const x = (i % 20) / 6;
        const y = Math.floor(i / 20) / 10;
        const v = fieldValue(theme, x, y, 1.2, 0.5, 1.3);
        expect(v, theme).toBeGreaterThanOrEqual(0);
        expect(v, theme).toBeLessThanOrEqual(1);
        expect(fieldValue(theme, x, y, 1.2, 0.5, 1.3)).toBe(v);
      }
  });
});

/* ---------- cipher field ---------- */

describe("cipher field", () => {
  it("hides real cyber-law terms in both languages, with proper Uzbek letters", () => {
    expect(CIPHER_TERMS.uz).toContain("SHAXSGA DOIR MAʼLUMOT");
    expect(CIPHER_TERMS.en).toContain("PERSONAL DATA");
    for (const term of [...CIPHER_TERMS.uz, ...CIPHER_TERMS.en]) {
      expect(term).toBe(term.toUpperCase());
      expect(term).not.toMatch(/['’‘`]/); // only ʻ (U+02BB) and ʼ (U+02BC)
    }
    expect(new Set(CIPHER_GLYPHS).size).toBe(CIPHER_GLYPHS.length);
  });

  it("lays terms out inside the grid, one per row at most, deterministically", () => {
    const cols = 60;
    const rows = 12;
    const a = layoutTerms(cols, rows, CIPHER_TERMS.uz, 42, 20);
    expect(a).toEqual(layoutTerms(cols, rows, CIPHER_TERMS.uz, 42, 20));
    expect(a).toHaveLength(cols * rows);
    for (let r = 0; r < rows; r++) {
      const row = a.slice(r * cols, (r + 1) * cols);
      expect(row.slice(0, 20).every((c) => c === "")).toBe(true);
      const word = row.join("").trim();
      if (word) expect(CIPHER_TERMS.uz.some((t) => t.replace(/ /g, "") === word)).toBe(true);
    }
    expect(a.some((c) => c !== "")).toBe(true);
    // a grid too narrow for any term stays empty rather than overflowing
    expect(layoutTerms(3, 4, ["KIBERXAVFSIZLIK"], 1).every((c) => c === "")).toBe(true);
  });

  it("shows the page location like a terminal prompt, shortening ids", () => {
    expect(promptPath("/dashboard")).toBe("~/dashboard");
    expect(promptPath("/assignments/3f2a9c1e-0000-4000-8000-000000000001")).toBe("~/assignments/3f2a…");
    expect(promptPath("/")).toBe("~/");
  });
});

/* ---------- command palette ---------- */

describe("command palette search", () => {
  const items = [{ label: "Boshqaruv paneli" }, { label: "Talabalar" }, { label: "Oʻqituvchi qoʻllanmasi" }, { label: "Mini-testlar", keywords: "/tests" }];

  it("ignores case and Uzbek apostrophe variants", () => {
    for (const q of ["oqituvchi", "o'qituvchi", "Oʻqituvchi", "o‘qituvchi", "OʼQITUVCHI"]) expect(rankCommands(items, q)[0].label).toBe("Oʻqituvchi qoʻllanmasi");
  });

  it("ranks prefixes above substrings above subsequences and keeps order on ties", () => {
    expect(scoreMatch("tal", "Talabalar")).toBeGreaterThan(scoreMatch("lab", "Talabalar"));
    expect(scoreMatch("lab", "Talabalar")).toBeGreaterThan(scoreMatch("tlb", "Talabalar"));
    expect(scoreMatch("xyz", "Talabalar")).toBe(0);
    // letters scattered across a long label do not count as a match
    expect(scoreMatch("oqit", "Yorugʻ / qorongʻi mavzuni almashtirish")).toBe(0);
    expect(rankCommands(items, "").map((i) => i.label)).toEqual(items.map((i) => i.label));
    expect(rankCommands(items, "tests")[0].label).toBe("Mini-testlar");
  });
});

/* ---------- brand ---------- */

describe("brand", () => {
  it("is called CodeCourt in both languages, an English name without “lex”, and points at cyber law", () => {
    expect(dictionaries.uz.app.name).toBe("CodeCourt");
    expect(dictionaries.en.app.name).toBe("CodeCourt");
    expect(dictionaries.en.app.name).not.toMatch(/lex|pex/i);
    expect(dictionaries.uz.app.tagline).toMatch(/Kiberhuquq/);
    expect(dictionaries.en.app.tagline).toMatch(/[Cc]yber law/);
    expect(JSON.stringify(dictionaries)).not.toMatch(/LegalEdu|KiberLex/);
  });

  it("splits the wordmark where the second word starts", () => {
    expect(wordmarkSplit("CodeCourt")).toBe(4);
    expect(wordmarkSplit("Court")).toBe(-1);
    expect(wordmarkSplit("CODE")).toBe(-1);
  });
});

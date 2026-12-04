import { describe, expect, it } from "vitest";
import { starPoints } from "@/components/art/geometry";
import { PATTERN_VARS } from "@/components/art/patterns";
import { DEFAULT_SUBJECTS } from "@/lib/demo/subjects";
import { subjectTheme } from "@/lib/subject-theme";

describe("subject artwork", () => {
  it("gives each predefined subject its own theme", () => {
    const themes = Object.fromEntries(DEFAULT_SUBJECTS.map((s) => [s.code, subjectTheme(s)]));
    expect(themes).toEqual({ CYBER: "cyber", "LEGAL-ENG": "english", JUDICIAL: "judicial", ADMIN: "admin", FIN: "finance", CRIM: "criminal" });
  });

  it("recognises subjects a lecturer adds later, in Uzbek or English, and falls back to a generic scene", () => {
    expect(subjectTheme({ code: "S-101", name_uz: "Soliq huquqi", name_en: null })).toBe("finance");
    expect(subjectTheme({ code: "X1", name_uz: "Jinoyat-protsessual huquqi", name_en: "" })).toBe("criminal");
    expect(subjectTheme({ code: "K2", name_uz: "Konstitutsiyaviy huquq", name_en: "Constitutional Law" })).toBe("judicial");
    expect(subjectTheme({ code: "M3", name_uz: "Maʻmuriy jarayon", name_en: null })).toBe("admin");
    expect(subjectTheme({ code: "H9", name_uz: "Oila huquqi", name_en: "Family Law" })).toBe("generic");
    expect(subjectTheme(null)).toBe("generic");
  });

  it("draws eight-pointed stars", () => {
    expect(starPoints(0, 0, 10).split(" ")).toHaveLength(16);
    expect(starPoints(0, 0, 10).split(" ")[0]).toBe("0,-10");
  });

  it("builds ornaments as inline data URIs only (no external requests)", () => {
    for (const v of Object.values(PATTERN_VARS)) {
      expect(String(v)).toMatch(/^url\("data:image\/svg\+xml,/);
      expect(decodeURIComponent(String(v))).not.toMatch(/https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
    }
  });
});

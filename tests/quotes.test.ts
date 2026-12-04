import { describe, expect, it } from "vitest";
import { QUOTES, quoteAt, quoteTranslation, randomQuoteIndex, tickerOrder } from "@/lib/quotes";

describe("motivational quotes", () => {
  it("have unique ids and short enough text for a one-line strip", () => {
    expect(new Set(QUOTES.map((q) => q.id)).size).toBe(QUOTES.length);
    for (const q of QUOTES) expect(q.text.length, q.id).toBeLessThanOrEqual(160);
  });

  it("mix English, Russian and Uzbek originals, plus jurists, proverbs and motivation lines", () => {
    const count = (f: (q: (typeof QUOTES)[number]) => boolean) => QUOTES.filter(f).length;
    expect(count((q) => q.lang === "en")).toBeGreaterThanOrEqual(5);
    expect(count((q) => q.lang === "ru")).toBeGreaterThanOrEqual(5);
    expect(count((q) => q.lang === "uz")).toBeGreaterThanOrEqual(5);
    expect(count((q) => q.kind === "jurist")).toBeGreaterThanOrEqual(10);
    expect(count((q) => q.kind === "proverb")).toBeGreaterThanOrEqual(8);
    expect(count((q) => q.kind === "motivation")).toBeGreaterThanOrEqual(6);
    // the lecturer's own ideas: study well, and the competition will not wait
    expect(QUOTES.some((q) => q.kind === "motivation" && /raqobat/i.test(q.text))).toBe(true);
    expect(QUOTES.some((q) => q.kind === "motivation" && /oʻqi/i.test(q.text))).toBe(true);
  });

  it("can be read in both interface languages", () => {
    for (const q of QUOTES) {
      if (q.lang !== "uz") expect(q.uz, `${q.id} needs an Uzbek translation`).toBeTruthy();
      if (q.lang !== "en") expect(q.en, `${q.id} needs an English translation`).toBeTruthy();
      if (q.lang === "uz") expect(quoteTranslation(q, "uz")).toBeNull();
      if (q.lang === "en") expect(quoteTranslation(q, "en")).toBeNull();
    }
    const ru = QUOTES.find((q) => q.lang === "ru")!;
    expect(quoteTranslation(ru, "uz")).toBe(ru.uz);
    expect(quoteTranslation(ru, "en")).toBe(ru.en);
  });

  it("name a real person and a checkable source for every jurist, and no author for the platform's own lines", () => {
    for (const q of QUOTES) {
      if (q.kind === "jurist") {
        expect(q.author, q.id).toBeTruthy();
        expect(q.role?.uz && q.role?.en, q.id).toBeTruthy();
        expect(Boolean(q.source) || q.attributed === true, `${q.id}: a source, or marked as attributed`).toBe(true);
      } else expect(q.author, q.id).toBeUndefined();
    }
  });

  it("write Uzbek with ʻ and ʼ, never with ASCII or typographic apostrophes", () => {
    const uzTexts = QUOTES.flatMap((q) => [q.uz, q.lang === "uz" ? q.text : undefined, q.role?.uz]).filter(Boolean) as string[];
    for (const s of uzTexts) expect(s, s).not.toMatch(/['’‘`]/);
    expect(uzTexts.join(" ")).toMatch(/oʻ/);
  });

  it("rotate through every quote, wrapping in both directions", () => {
    expect(quoteAt(0)).toBe(QUOTES[0]);
    expect(quoteAt(QUOTES.length)).toBe(QUOTES[0]);
    expect(quoteAt(-1)).toBe(QUOTES[QUOTES.length - 1]);
    for (let i = 0; i < 50; i++) {
      const r = randomQuoteIndex();
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(QUOTES.length);
    }
  });

  it("orders the ticker as a permutation that alternates kinds", () => {
    for (const start of [0, 3, 17]) {
      const order = tickerOrder(start);
      expect(order).toHaveLength(QUOTES.length);
      expect(new Set(order.map((q) => q.id)).size).toBe(QUOTES.length);
      expect(order.slice(0, 3).map((q) => q.kind)).toEqual(["jurist", "motivation", "proverb"]);
    }
    expect(tickerOrder(1)[0]).not.toBe(tickerOrder(0)[0]);
  });
});

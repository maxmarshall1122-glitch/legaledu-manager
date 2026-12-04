import type { SubjectTheme } from "@/lib/subject-theme";
import type { MotifName } from "./motifs";

/**
 * Generative 1-bit subject covers: a per-theme mathematical field plus the
 * subject's line motif, reduced to three colours with ordered (Bayer)
 * dithering. Everything here is pure and deterministic, so the same subject
 * always gets the same cover and the maths can be unit-tested; the canvas
 * drawing lives in dither-cover.tsx.
 */

/** 8×8 Bayer threshold matrix, normalised to (0, 1). */
export const BAYER8: readonly number[] = (() => {
  let m = [[0]];
  for (let size = 1; size < 8; size *= 2) {
    const next: number[][] = Array.from({ length: size * 2 }, () => new Array<number>(size * 2).fill(0));
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const v = m[y][x] * 4;
        next[y][x] = v;
        next[y][x + size] = v + 2;
        next[y + size][x] = v + 3;
        next[y + size][x + size] = v + 1;
      }
    m = next;
  }
  return m.flat().map((v) => (v + 0.5) / 64);
})();

export interface CoverPalette {
  /** background */
  ink: string;
  /** dithered field */
  dot: string;
  /** the motif's own line */
  core: string;
  motif: MotifName;
}

export const COVER: Record<SubjectTheme, CoverPalette> = {
  cyber: { ink: "#0a0f0b", dot: "#c4f542", core: "#f2ffd1", motif: "lock-keyhole" },
  finance: { ink: "#06201a", dot: "#3fe0a1", core: "#e6fff4", motif: "coins" },
  criminal: { ink: "#1c0b08", dot: "#ff6b42", core: "#ffe6dc", motif: "fingerprint-pattern" },
  admin: { ink: "#0c0d33", dot: "#8b7dff", core: "#eeebff", motif: "landmark" },
  judicial: { ink: "#170d22", dot: "#f2c14e", core: "#fff4d6", motif: "scale" },
  english: { ink: "#04212a", dot: "#4fd6ff", core: "#e3f9ff", motif: "languages" },
  generic: { ink: "#101418", dot: "#c9d1d9", core: "#ffffff", motif: "book-open" },
};

/** Small deterministic string hash (FNV-1a). */
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * The theme's field at a point, in units of the cover's height (x runs from 0
 * to width/height, y from 0 to 1). (cx, cy) is the motif's centre in the same
 * units; `phase` comes from the seed. Returns 0..1 (density of lit pixels).
 */
export function fieldValue(theme: SubjectTheme, x: number, y: number, cx: number, cy: number, phase: number): number {
  const dx = x - cx;
  const dy = y - cy;
  const d = Math.hypot(dx, dy);
  const fall = Math.exp(-d * 1.7);
  switch (theme) {
    case "cyber": {
      // signal rings spreading from the lock, crossed by data rows
      const rings = 0.5 + 0.5 * Math.cos(d * 38 - phase);
      const row = Math.floor(y * 24);
      const bits = ((row * 7 + Math.floor(x * 30 + phase * 3)) % 11 === 0 ? 0.45 : 0) * (row % 3 === 0 ? 1 : 0);
      return clamp01(rings * fall * 0.85 + bits + 0.04);
    }
    case "finance": {
      // a rising bar chart behind the coins
      const i = Math.floor(x * 7 + phase);
      const h = 0.18 + 0.1 * (i % 7) + 0.08 * Math.sin(i * 1.7 + phase);
      const inBar = (x * 7 + phase) % 1 < 0.62 && 1 - y < h;
      return clamp01((inBar ? 0.5 + 0.35 * (1 - y) : 0.03) * 0.9 + fall * 0.22);
    }
    case "criminal": {
      // fingerprint ridges: warped ellipses around the motif
      const a = Math.atan2(dy, dx);
      const e = Math.hypot(dx, dy * 1.35);
      const ridges = 0.5 + 0.5 * Math.sin(e * 64 + 1.6 * Math.sin(a * 3 + phase));
      return clamp01(ridges * Math.exp(-e * 1.45) * 0.9 + 0.03);
    }
    case "admin": {
      // a colonnade: vertical bands under a pediment gradient
      const col = (x * 6 + phase * 0.2) % 1;
      const band = col > 0.18 && col < 0.5 ? 0.5 + 0.3 * y : 0.06;
      const ped = y < 0.18 ? 0.35 * (1 - y / 0.18) : 0;
      return clamp01(band * 0.85 + ped + fall * 0.15);
    }
    case "judicial": {
      // a sunburst of rays rising from below the scales
      const a = Math.atan2(y - 1.15, x - cx);
      const rays = 0.5 + 0.5 * Math.cos(a * 26 + phase);
      const r = Math.hypot(x - cx, y - 1.15);
      return clamp01(rays * clamp01(1.25 - r * 0.85) * 0.75 + 0.03);
    }
    case "english": {
      // interference of waves: speech, text lines
      const w = Math.sin((y + 0.07 * Math.sin(x * 7 + phase)) * 44);
      return clamp01((0.5 + 0.5 * w) * (0.25 + 0.55 * fall) + 0.04);
    }
    default: {
      const n = 0.5 + 0.5 * Math.sin(x * 5 + phase) * Math.sin(y * 7 - phase);
      return clamp01((1.05 - d * 0.9) * 0.55 + n * 0.18);
    }
  }
}

/** Colour level of one pixel: 0 ink, 1 dot, 2 core. `glow` and `core` are the motif masks (0..1). */
export function ditherLevel(field: number, glow: number, core: number, px: number, py: number): 0 | 1 | 2 {
  if (core > 0.5) return 2;
  const v = Math.max(field * 0.72, glow * 0.95);
  return v > BAYER8[(py & 7) * 8 + (px & 7)] ? 1 : 0;
}

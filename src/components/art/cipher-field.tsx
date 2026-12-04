"use client";

import { useEffect, useRef } from "react";
import { useI18n } from "@/components/i18n-provider";
import { CIPHER_GLYPHS, CIPHER_TERMS, layoutTerms } from "./cipher";

const CW = 14;
const CH = 20;
const FONT = '500 12px "Red Hat Mono Variable", ui-monospace, monospace';
const STEPS = 12;
const LIME = Array.from({ length: STEPS + 1 }, (_, k) => `rgba(196,245,66,${(0.22 + (0.78 * k) / STEPS).toFixed(3)})`);
const VIOLET = Array.from({ length: STEPS + 1 }, (_, k) => `rgba(161,151,255,${(0.08 + (0.55 * k) / STEPS).toFixed(3)})`);
const DIM = "rgba(232,236,239,0.075)";
const q = (v: number) => Math.max(0, Math.min(STEPS, Math.round(v * STEPS)));

/**
 * Cipher field: a grid of scrambling glyphs on an ink panel. Cyber-law terms
 * are hidden in it and "decrypt" (turn lime) where the pointer passes; without
 * a pointer a slow scanner wanders across. Static under reduced motion, paused
 * when off-screen or in a background tab. Purely decorative (aria-hidden).
 */
export function CipherField({ className, termsFrom = 0.42 }: { className?: string; termsFrom?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { locale } = useI18n();
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const host = canvas.parentElement ?? canvas;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const terms = CIPHER_TERMS[locale === "en" ? "en" : "uz"];
    const seed = (Math.random() * 2 ** 31) | 0;
    const G = CIPHER_GLYPHS.length;
    let W = 0;
    let H = 0;
    let cols = 0;
    let rows = 0;
    let ox = 0;
    let oy = 0;
    let hidden: string[] = [];
    let glyph = new Uint8Array(0);
    let reveal = new Float32Array(0);
    let flipAt = new Float32Array(0);
    let px = -1e4;
    let py = -1e4;
    let pointerAt = -1e9;
    let raf = 0;
    let last = 0;
    let onScreen = true;

    const draw = (now: number) => {
      ctx.clearRect(0, 0, W, H);
      ctx.font = FONT;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      let fx = px;
      let fy = py;
      if (!reduce && now - pointerAt > 2500) {
        const t = now / 1000;
        fx = W * (0.62 + 0.34 * Math.sin(t * 0.33));
        fy = H * (0.5 + 0.45 * Math.sin(t * 0.57 + 1));
      }
      const R = Math.max(90, Math.min(170, W * 0.13));
      for (let r = 0; r < rows; r++) {
        const y = oy + r * CH + CH / 2;
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const x = ox + c * CW + CW / 2;
          const d = Math.hypot(x - fx, y - fy);
          const heat = d < R ? 1 - d / R : 0;
          if (!reduce) {
            if (hidden[i]) reveal[i] = Math.max(reveal[i] * 0.988, heat > 0.15 ? Math.min(1, heat * 1.7) : 0);
            if (now > flipAt[i]) {
              glyph[i] = (Math.random() * G) | 0;
              flipAt[i] = now + (heat > 0 ? 50 + Math.random() * 180 : 500 + Math.random() * 3500);
            }
          }
          if (hidden[i] && reveal[i] > 0.06) {
            ctx.fillStyle = LIME[q(reveal[i])];
            ctx.fillText(hidden[i], x, y);
          } else {
            ctx.fillStyle = heat > 0.04 ? VIOLET[q(heat)] : DIM;
            ctx.fillText(CIPHER_GLYPHS[glyph[i]], x, y);
          }
        }
      }
    };

    const setup = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = rect.width;
      H = rect.height;
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.max(1, Math.floor(W / CW));
      rows = Math.max(1, Math.floor(H / CH));
      ox = (W - cols * CW) / 2;
      oy = (H - rows * CH) / 2;
      hidden = layoutTerms(cols, rows, terms, seed, W > 640 ? Math.floor(cols * termsFrom) : 0);
      glyph = Uint8Array.from({ length: cols * rows }, () => (Math.random() * G) | 0);
      reveal = new Float32Array(cols * rows);
      flipAt = Float32Array.from({ length: cols * rows }, () => Math.random() * 3000);
      if (reduce) {
        hidden.forEach((ch, i) => {
          if (ch) reveal[i] = 0.55;
        });
        draw(0);
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!onScreen || document.hidden || now - last < 42) return;
      last = now;
      draw(now);
    };

    const move = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      px = e.clientX - rect.left;
      py = e.clientY - rect.top;
      pointerAt = performance.now();
    };
    const leave = () => {
      pointerAt = -1e9;
    };

    setup();
    const ro = new ResizeObserver(setup);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
    });
    io.observe(canvas);
    void document.fonts?.load(FONT).then(() => reduce && draw(0));
    if (!reduce) {
      host.addEventListener("pointermove", move);
      host.addEventListener("pointerleave", leave);
      raf = requestAnimationFrame(frame);
    }
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
    };
  }, [locale, termsFrom]);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}

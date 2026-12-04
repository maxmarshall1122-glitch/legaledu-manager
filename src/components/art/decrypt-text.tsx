"use client";

import { useEffect, useState } from "react";

/**
 * Text that "decrypts" once when it appears: letters resolve left to right out
 * of scrambled ones taken from the same text (so the line barely changes
 * width). Server-rendered as the final text; skipped under reduced motion and
 * during a mini-test. Give the parent an aria-label with the real text so the
 * accessible name never changes, and key it by the text so a new text starts
 * a fresh run.
 */
export function DecryptText({ text }: { text: string }) {
  const [shown, setShown] = useState(text);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.querySelector(".test-runner")) return;
    const chars = Array.from(text);
    const pool = chars.filter((c) => c.trim());
    if (!pool.length) return;
    const span = Math.min(700, 260 + chars.length * 16);
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = now - start;
      if (t >= span + 80) {
        setShown(text);
        return;
      }
      setShown(chars.map((c, i) => (!c.trim() || t >= 80 + (i / chars.length) * span ? c : pool[(Math.random() * pool.length) | 0])).join(""));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text]);
  return <>{shown}</>;
}

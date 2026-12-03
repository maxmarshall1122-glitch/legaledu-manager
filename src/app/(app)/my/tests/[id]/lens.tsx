"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export interface LensBlock {
  text: string;
  strong?: boolean;
  /** Empty lines before the block. */
  gap?: number;
}

function wrapLine(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  if (!text.trim()) return [""];
  const out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= width) {
      line = candidate;
      continue;
    }
    if (line) out.push(line);
    // Very long words are split by characters.
    let rest = word;
    while (ctx.measureText(rest).width > width && rest.length > 1) {
      let cut = rest.length - 1;
      while (cut > 1 && ctx.measureText(rest.slice(0, cut)).width > width) cut--;
      out.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    line = rest;
  }
  if (line) out.push(line);
  return out;
}

/**
 * "Reading lens": the question is drawn on a canvas (not as selectable page
 * text) and stays blurred except for a narrow band that follows the mouse —
 * or the finger on touch screens (tap to move). A photo or screenshot of the
 * screen therefore captures at most a couple of readable lines.
 */
export function LensText({ blocks, label, hint }: { blocks: LensBlock[]; label: string; hint: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sharpRef = useRef<HTMLCanvasElement | null>(null);
  const blurRef = useRef<HTMLCanvasElement | null>(null);
  const layoutRef = useRef<{ w: number; h: number; dpr: number; lineH: number }>({ w: 0, h: 0, dpr: 1, lineH: 24 });
  const bandRef = useRef(0);
  const frame = useRef(0);
  const [height, setHeight] = useState(120);
  const key = useMemo(() => JSON.stringify(blocks), [blocks]);

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    const sharp = sharpRef.current;
    const blur = blurRef.current;
    if (!canvas || !sharp || !blur) return;
    const { dpr, lineH, h } = layoutRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(blur, 0, 0);
    const band = Math.round(lineH * 2.3 * dpr);
    const center = Math.min(Math.max(bandRef.current, 0), h) * dpr;
    const top = Math.max(0, Math.min(canvas.height - band, Math.round(center - band / 2)));
    ctx.drawImage(sharp, 0, top, canvas.width, band, 0, top, canvas.width, band);
  }, []);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const parsed = JSON.parse(key) as LensBlock[];
    const render = () => {
      const style = getComputedStyle(wrap);
      const w = Math.max(240, Math.floor(wrap.clientWidth));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const fontSize = w < 480 ? 15 : 17;
      const lineH = Math.round(fontSize * 1.6);
      const family = style.fontFamily || "sans-serif";
      const measure = document.createElement("canvas").getContext("2d")!;
      const lines: { text: string; strong: boolean; y: number }[] = [];
      let y = lineH * 0.9;
      for (const b of parsed) {
        y += (b.gap ?? 0) * lineH;
        measure.font = `${b.strong ? 600 : 400} ${fontSize}px ${family}`;
        for (const para of b.text.split("\n")) {
          for (const line of wrapLine(measure, para, w - 16)) {
            lines.push({ text: line, strong: Boolean(b.strong), y });
            y += lineH;
          }
        }
      }
      const h = Math.ceil(y);
      const W = w * dpr;
      const H = h * dpr;
      const sharp = document.createElement("canvas");
      sharp.width = W;
      sharp.height = H;
      const s = sharp.getContext("2d")!;
      s.scale(dpr, dpr);
      s.fillStyle = style.color;
      s.textBaseline = "alphabetic";
      for (const l of lines) {
        s.font = `${l.strong ? 600 : 400} ${fontSize}px ${family}`;
        s.fillText(l.text, 8, l.y);
      }
      // Blur by down- and up-scaling (works in every browser, unlike ctx.filter).
      const small = document.createElement("canvas");
      small.width = Math.max(1, Math.round(W / 9));
      small.height = Math.max(1, Math.round(H / 9));
      const sm = small.getContext("2d")!;
      sm.imageSmoothingEnabled = true;
      sm.drawImage(sharp, 0, 0, small.width, small.height);
      const blur = document.createElement("canvas");
      blur.width = W;
      blur.height = H;
      const b = blur.getContext("2d")!;
      b.imageSmoothingEnabled = true;
      b.imageSmoothingQuality = "high";
      b.globalAlpha = 0.85;
      b.drawImage(small, 0, 0, W, H);
      sharpRef.current = sharp;
      blurRef.current = blur;
      canvas.width = W;
      canvas.height = H;
      layoutRef.current = { w, h, dpr, lineH };
      setHeight(h);
      bandRef.current = Math.min(bandRef.current || lineH, h);
      paint();
    };
    render();
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(render);
    });
    ro.observe(wrap);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, [key, paint]);

  const moveTo = (clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    bandRef.current = clientY - rect.top;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(paint);
  };

  return (
    <div ref={wrapRef} className="relative text-foreground">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        tabIndex={0}
        style={{ width: "100%", height, touchAction: "pan-y" }}
        className="block cursor-crosshair rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        onPointerMove={(e) => e.pointerType === "mouse" && moveTo(e.clientY)}
        onPointerDown={(e) => moveTo(e.clientY)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          e.preventDefault();
          const { lineH, h } = layoutRef.current;
          bandRef.current = Math.max(0, Math.min(h, bandRef.current + (e.key === "ArrowDown" ? lineH : -lineH)));
          paint();
        }}
      />
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </div>
  );
}

/** Semi-transparent moving watermark with the student's identity (deters photos and screen sharing). */
export function Watermark({ text }: { text: string }) {
  const [pos, setPos] = useState({ x: 8, y: 12 });
  const [clock, setClock] = useState("");
  useEffect(() => {
    const tick = () => {
      setPos({ x: 4 + Math.random() * 44, y: 6 + Math.random() * 70 });
      setClock(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    };
    tick();
    const id = window.setInterval(tick, 3500);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-hidden="true">
      <div
        className="absolute -rotate-12 whitespace-nowrap text-sm font-semibold text-foreground/15 transition-all duration-[2500ms] ease-in-out select-none"
        style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
      >
        {text} · {clock}
      </div>
      <div
        className="absolute rotate-6 whitespace-nowrap text-xs font-semibold text-foreground/10 transition-all duration-[2500ms] ease-in-out select-none"
        style={{ left: `${(pos.x + 37) % 70}%`, top: `${(pos.y + 41) % 85}%` }}
      >
        {text}
      </div>
    </div>
  );
}

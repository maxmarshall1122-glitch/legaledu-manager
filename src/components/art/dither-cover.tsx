"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import type { SubjectTheme } from "@/lib/subject-theme";
import { COVER, ditherLevel, fieldValue, hash, hexToRgb } from "./dither";
import { MOTIFS, type MotifElement } from "./motifs";

/** The motif as one Path2D in its 24×24 design space. */
function motifPath(name: keyof typeof MOTIFS): Path2D {
  const p = new Path2D();
  for (const el of MOTIFS[name] as MotifElement[]) {
    if (el[0] === "path") p.addPath(new Path2D(el[1].d));
    else if (el[0] === "circle") {
      const a = el[1];
      p.moveTo(+a.cx + +a.r, +a.cy);
      p.arc(+a.cx, +a.cy, +a.r, 0, Math.PI * 2);
    } else {
      const a = el[1];
      p.roundRect(+(a.x ?? 0), +(a.y ?? 0), +a.width, +a.height, +(a.rx ?? 0));
    }
  }
  return p;
}

function alphaMask(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): Uint8ClampedArray {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return new Uint8ClampedArray(w * h * 4);
  draw(ctx);
  return ctx.getImageData(0, 0, w, h).data;
}

/** Draws the cover into `canvas` at its current (low) resolution. */
function renderCover(canvas: HTMLCanvasElement, theme: SubjectTheme, seed: string, motifScale: number) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext("2d");
  if (!ctx || w < 2 || h < 2) return;
  const pal = COVER[theme];
  const s = hash(`${theme}:${seed}`);
  const phase = ((s % 1000) / 1000) * Math.PI * 2;
  const wide = w / h > 1.45;
  const cx = (wide ? 0.72 : 0.5) * w + (((s >> 10) % 9) - 4) * 0.01 * w;
  const cy = 0.5 * h + (((s >> 14) % 7) - 3) * 0.012 * h;
  const size = Math.min(h * motifScale, w * 0.78);
  const path = motifPath(pal.motif);
  const place = (c: CanvasRenderingContext2D) => {
    c.translate(cx - size / 2, cy - size / 2);
    c.scale(size / 24, size / 24);
    c.lineCap = "round";
    c.lineJoin = "round";
    c.strokeStyle = "#fff";
  };
  const core = alphaMask(w, h, (c) => {
    place(c);
    c.lineWidth = Math.max(1.6, 26 / size);
    c.stroke(path);
  });
  const glow = alphaMask(w, h, (c) => {
    place(c);
    c.lineWidth = Math.max(4, 70 / size);
    c.shadowColor = "#fff";
    c.shadowBlur = size * 0.16;
    c.globalAlpha = 0.55;
    c.stroke(path);
  });
  const colours = [hexToRgb(pal.ink), hexToRgb(pal.dot), hexToRgb(pal.core)];
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const f = fieldValue(theme, x / h, y / h, cx / h, cy / h, phase);
      const rgb = colours[ditherLevel(f, glow[i + 3] / 255, core[i + 3] / 255, x, y)];
      img.data[i] = rgb[0];
      img.data[i + 1] = rgb[1];
      img.data[i + 2] = rgb[2];
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
}

/**
 * A subject's generative cover. Server-rendered as a plain two-colour ground;
 * the dithered picture is drawn on the client (no images, no requests) and
 * redrawn only when the element changes size. Decorative.
 */
export function DitherCover({ theme, seed = "", pixel = 3, motifScale = 0.66, className }: { theme: SubjectTheme; seed?: string; pixel?: number; motifScale?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let last = "";
    const draw = () => {
      const r = canvas.getBoundingClientRect();
      const w = Math.max(4, Math.round(r.width / pixel));
      const h = Math.max(4, Math.round(r.height / pixel));
      if (`${w}x${h}` === last) return;
      last = `${w}x${h}`;
      canvas.width = w;
      canvas.height = h;
      renderCover(canvas, theme, seed, motifScale);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [theme, seed, pixel, motifScale]);
  const pal = COVER[theme];
  return (
    <div className={cn("relative overflow-hidden", className)} style={{ background: `radial-gradient(120% 120% at 72% 50%, ${pal.dot}40 0%, ${pal.ink} 62%)` }} aria-hidden="true">
      <canvas ref={ref} className="pixelated absolute inset-0 h-full w-full" />
    </div>
  );
}

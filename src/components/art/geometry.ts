/** Geometry for girih (Central Asian tile) ornaments. Pure functions, usable on the server and in the browser. */

/** Points of an n-pointed star: outer radius R, inner radius r, first point straight up (rotated by `rot` degrees). */
export function starPoints(cx: number, cy: number, R: number, r = R * 0.7654, n = 8, rot = 0): string {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = ((rot - 90 + (i * 180) / n) * Math.PI) / 180;
    const rad = i % 2 === 0 ? R : r;
    pts.push(`${round(cx + rad * Math.cos(a))},${round(cy + rad * Math.sin(a))}`);
  }
  return pts.join(" ");
}

/** CSS clip-path for an 8-pointed star medallion (two overlapping squares). */
export const OCTAGRAM_CLIP = `polygon(${starPoints(50, 50, 50, 50 * 0.86, 8, 22.5)
  .split(" ")
  .map((p) => p.split(",").map((v) => `${v}%`).join(" "))
  .join(", ")})`;

function round(v: number) {
  return Math.round(v * 100) / 100;
}

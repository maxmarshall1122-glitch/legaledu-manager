import { starPoints } from "./geometry";
import { motifMarkup, type MotifName } from "./motifs";

/**
 * Repeating ornaments as SVG data URIs, exposed as CSS custom properties on
 * <body>. The girih lattice and the motif wallpaper are used as CSS masks (their
 * colour comes from a theme token), the tile strip is a coloured majolica border.
 * Built once per server process; no external requests.
 */
const uri = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

/** Khatam lattice: 8-pointed stars on a square grid joined by straight bands, with small diamonds between. */
function girihTile(): string {
  const S = 64;
  const R = 13;
  const d = R * Math.SQRT1_2;
  const stars = [
    [S / 2, S / 2],
    [0, 0],
    [S, 0],
    [0, S],
    [S, S],
  ]
    .map(([x, y]) => `<polygon points="${starPoints(x, y, R)}"/>`)
    .join("");
  const diamonds = [
    [S / 2, 0],
    [S / 2, S],
    [0, S / 2],
    [S, S / 2],
  ]
    .map(([x, y]) => `<polygon points="${starPoints(x, y, 5, 2.2, 4)}"/>`)
    .join("");
  const c = S / 2;
  const bands = [
    // axial bands from the centre star to the diamonds
    `M${c} ${c - R}V5`,
    `M${c} ${c + R}V${S - 5}`,
    `M${c - R} ${c}H5`,
    `M${c + R} ${c}H${S - 5}`,
    // diagonal bands from the centre star to the corner stars
    `M${c - d} ${c - d}L${d} ${d}`,
    `M${c + d} ${c - d}L${S - d} ${d}`,
    `M${c - d} ${c + d}L${d} ${S - d}`,
    `M${c + d} ${c + d}L${S - d} ${S - d}`,
  ].join("");
  return svg(S, S, `<g fill="none" stroke="#000" stroke-width="1.1" stroke-linejoin="round">${stars}${diamonds}<path d="${bands}"/></g>`);
}

/** Wallpaper of legal motifs (scales, gavel, columns, codes, seal…) scattered with small stars. */
function motifTile(): string {
  const W = 360;
  const placed: [MotifName, number, number, number, number][] = [
    ["scale", 20, 18, 1.6, -8],
    ["book-open", 150, 30, 1.4, 6],
    ["gavel", 270, 14, 1.5, 12],
    ["landmark", 82, 112, 1.5, 0],
    ["feather", 206, 104, 1.4, -14],
    ["fingerprint-pattern", 306, 128, 1.3, 8],
    ["scroll-text", 18, 214, 1.4, 10],
    ["coins", 140, 196, 1.3, -6],
    ["stamp", 250, 214, 1.4, 4],
    ["globe", 330, 270, 1.2, 0],
    ["lock-keyhole", 86, 292, 1.3, -10],
    ["languages", 192, 292, 1.3, 6],
    ["graduation-cap", 286, 314, 1.3, -4],
  ];
  const motifs = placed
    .map(([name, x, y, s, rot]) => `<g transform="translate(${x} ${y}) rotate(${rot} ${12 * s} ${12 * s}) scale(${s})">${motifMarkup(name)}</g>`)
    .join("");
  const stars = [
    [118, 92],
    [236, 66],
    [40, 160],
    [334, 202],
    [210, 250],
    [36, 330],
    [154, 352],
  ]
    .map(([x, y]) => `<polygon points="${starPoints(x, y, 5)}" fill="#000" stroke="none"/>`)
    .join("");
  return svg(W, W, `<g fill="none" stroke="#000" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">${motifs}${stars}</g>`);
}

/** Majolica border: lapis ground, turquoise lozenges, gold beads, ivory hairlines. */
function tileStrip(): string {
  return svg(
    28,
    10,
    `<rect width="28" height="10" fill="#1f3c96"/><rect width="28" height="1" fill="#f3e6c4"/><rect y="9" width="28" height="1" fill="#f3e6c4"/>` +
      `<polygon points="14,1.8 21,5 14,8.2 7,5" fill="#2bb3b1"/><polygon points="14,3.6 17,5 14,6.4 11,5" fill="#f3e6c4"/>` +
      `<circle cx="0" cy="5" r="1.6" fill="#e9b949"/><circle cx="28" cy="5" r="1.6" fill="#e9b949"/>`,
  );
}

export const PATTERN_VARS = {
  "--girih": uri(girihTile()),
  "--motifs": uri(motifTile()),
  "--tile-strip": uri(tileStrip()),
} as React.CSSProperties;

import { cn } from "@/lib/cn";
import { starPoints } from "./geometry";

/** Logo: a gold eight-pointed star (girih) holding the scales of justice. */
export function BrandMark({ className, size = 40 }: { className?: string; size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={className} aria-hidden="true" focusable="false">
      <polygon points={starPoints(24, 24, 23, 19.6, 8, 22.5)} fill="#e9b949" />
      <polygon points={starPoints(24, 24, 18.5, 15.8, 8, 0)} fill="#13235c" />
      <circle cx="24" cy="24" r="13" fill="none" stroke="#e9b949" strokeOpacity="0.55" strokeWidth="0.8" />
      <g transform="translate(14 14) scale(0.8333)" fill="none" stroke="#fbf3df" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3v18" />
        <path d="m19 8 3 8a5 5 0 0 1-6 0zV7" />
        <path d="M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1" />
        <path d="m5 8 3 8a5 5 0 0 1-6 0zV7" />
        <path d="M7 21h10" />
      </g>
    </svg>
  );
}

/** One pishtaq (portal) with a pointed arch cut out, as a single even-odd path. */
function portal(x: number, y: number, w: number, h: number) {
  const cx = x + w / 2;
  const aw = w * 0.56;
  const ax = cx - aw / 2;
  const top = y + h * 0.2;
  const spring = y + h * 0.48;
  return (
    `M${x} ${y + h}V${y}H${x + w}V${y + h}Z` +
    `M${ax} ${y + h}V${spring}Q${ax} ${top + 4} ${cx} ${top}Q${ax + aw} ${top + 4} ${ax + aw} ${spring}V${y + h}Z`
  );
}

/** Silhouette of a square of three madrasa portals with domes and minarets. Decorative. */
export function Skyline({ className, color = "#e9b949" }: { className?: string; color?: string }) {
  const minaret = (x: number, top: number) => `M${x} 120V${top + 10}h-1.5l3.5-8 3.5 8H${x + 5}V120Z`;
  return (
    <svg viewBox="0 0 260 120" preserveAspectRatio="xMidYMax meet" className={cn("block", className)} aria-hidden="true" focusable="false">
      <g fill={color} fillRule="evenodd">
        {/* domes behind the portals */}
        <path d="M104 44Q104 14 130 6Q156 14 156 44Z" />
        <path d="M30 70Q30 50 46 44Q62 50 62 70Z" />
        <path d="M198 70Q198 50 214 44Q230 50 230 70Z" />
        <rect x="128.5" y="0" width="3" height="8" />
        <path d={portal(18, 66, 56, 54)} />
        <path d={portal(96, 40, 68, 80)} />
        <path d={portal(186, 66, 56, 54)} />
        <path d={minaret(8, 34)} />
        <path d={minaret(84, 30)} />
        <path d={minaret(171, 30)} />
        <path d={minaret(247, 34)} />
        <rect x="0" y="117" width="260" height="3" />
      </g>
    </svg>
  );
}

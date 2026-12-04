import { BookOpen, Coins, FingerprintPattern, Gavel, Landmark, Languages, LockKeyhole, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import type { SubjectTheme } from "@/lib/subject-theme";
import { OCTAGRAM_CLIP, starPoints } from "./geometry";

/**
 * Subject artwork: every subject area has its own scene (drawn here as inline
 * SVG, no image files, no external requests) on a majolica ground with a girih
 * lattice. Colours are fixed because the artwork always sits on a dark ground.
 * No hooks: usable from server and client components.
 */
const IV = "#fbf3df"; // ivory
const GD = "#efc15a"; // gold
const GD2 = "#b98a24"; // dark gold
const TQ = "#5fd4cb"; // turquoise
const TC = "#e2865a"; // terracotta
const NIGHT = "#13235c";

export const THEME_STYLE: Record<SubjectTheme, { ground: string; emblem: string; icon: LucideIcon }> = {
  cyber: { ground: "linear-gradient(135deg,#0a4652 0%,#10306e 72%,#13235c 100%)", emblem: "#0f6470", icon: LockKeyhole },
  finance: { ground: "linear-gradient(135deg,#17513f 0%,#1a3f78 78%,#13235c 100%)", emblem: "#1c6b52", icon: Coins },
  criminal: { ground: "linear-gradient(135deg,#5a2318 0%,#3a1f45 55%,#13235c 100%)", emblem: "#9a3f22", icon: FingerprintPattern },
  admin: { ground: "linear-gradient(135deg,#2448a8 0%,#1a3378 60%,#101d4d 100%)", emblem: "#1f3c96", icon: Landmark },
  judicial: { ground: "linear-gradient(135deg,#3b2a78 0%,#25246a 55%,#13235c 100%)", emblem: "#4b3a9a", icon: Gavel },
  english: { ground: "linear-gradient(135deg,#0d6f73 0%,#185092 65%,#13235c 100%)", emblem: "#0f7a77", icon: Languages },
  generic: { ground: "linear-gradient(135deg,#6b4513 0%,#2a3a80 60%,#13235c 100%)", emblem: "#8a5a00", icon: BookOpen },
};

function CyberScene() {
  return (
    <g>
      <g fill="none" stroke={TQ} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.75">
        <path d="M0 30H58L73 45H104" />
        <path d="M0 112H46L66 92H100" />
        <path d="M240 22H206L191 37H178" />
        <path d="M240 118H210L195 103H178" />
        <path d="M0 72H34" />
        <circle cx="104" cy="45" r="3" />
        <circle cx="100" cy="92" r="3" />
        <circle cx="178" cy="37" r="3" />
        <circle cx="178" cy="103" r="3" />
        <circle cx="34" cy="72" r="3" />
      </g>
      <g fontFamily="ui-monospace,monospace" fontSize="9" fill={IV} opacity="0.35">
        <text x="12" y="58">1011 0100</text>
        <text x="16" y="92">0110 1101</text>
        <text x="196" y="72">0101</text>
      </g>
      <path d="M140 18C160 27 172 27 184 25V68C184 97 163 112 140 123C117 112 96 97 96 68V25C108 27 120 27 140 18Z" fill="rgba(255,255,255,0.07)" stroke={GD} strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M131 66V58a9 9 0 0 1 18 0V66" fill="none" stroke={GD} strokeWidth="3.2" />
      <rect x="124" y="65" width="32" height="27" rx="4" fill={GD} />
      <circle cx="140" cy="76" r="3.4" fill={NIGHT} />
      <rect x="138.8" y="77" width="2.4" height="8" rx="1" fill={NIGHT} />
    </g>
  );
}

function FinanceScene() {
  const bars: [number, number, string][] = [
    [148, 30, TQ],
    [168, 46, TQ],
    [188, 62, TQ],
    [208, 84, GD],
  ];
  return (
    <g>
      <path d="M130 120H236" stroke={IV} strokeOpacity="0.5" strokeWidth="1.4" />
      {bars.map(([x, h, c]) => (
        <rect key={x} x={x} y={120 - h} width="13" height={h} rx="2" fill={c} opacity="0.88" />
      ))}
      <polyline points="138,104 162,90 182,95 204,68 228,42" fill="none" stroke={IV} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M219 41H229V51" fill="none" stroke={IV} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      {[0, 1, 2, 3].map((i) => {
        const y = 116 - i * 9;
        return (
          <g key={i}>
            <rect x="72" y={y - 4} width="46" height="9" fill="#c9952d" />
            <ellipse cx="95" cy={y - 4} rx="23" ry="6.5" fill={GD} stroke={GD2} strokeWidth="1" />
          </g>
        );
      })}
      <circle cx="56" cy="56" r="21" fill="rgba(255,255,255,0.06)" stroke={GD} strokeWidth="2.6" />
      <circle cx="56" cy="56" r="15" fill="none" stroke={GD} strokeWidth="1" />
      <text x="56" y="62" textAnchor="middle" fontSize="17" fontWeight="700" fill={GD}>
        %
      </text>
    </g>
  );
}

function CriminalScene() {
  const ridges = [8, 14, 20, 26, 32, 38, 44];
  return (
    <g>
      <g fill="none" stroke={IV} strokeWidth="2" strokeLinecap="round" opacity="0.55">
        {ridges.map((r, i) => (
          <ellipse key={r} cx="140" cy="70" rx={r * 0.78} ry={r} strokeDasharray={`${r * 2.4} ${5 + (i % 3) * 3}`} transform={`rotate(${i * 23} 140 70)`} />
        ))}
      </g>
      <circle cx="184" cy="88" r="25" fill="rgba(255,255,255,0.08)" stroke={GD} strokeWidth="4.2" />
      <path d="M202 106L228 132" stroke={GD} strokeWidth="8" strokeLinecap="round" />
      <g transform="translate(58 34) rotate(-12)">
        <rect width="34" height="22" rx="3" fill={TC} />
        <circle cx="7" cy="11" r="2.6" fill={NIGHT} />
        <path d="M14 8H29M14 14H25" stroke={IV} strokeWidth="1.6" strokeLinecap="round" />
      </g>
      <path d="M50 46C40 54 34 66 36 80" fill="none" stroke={TC} strokeWidth="1.4" strokeDasharray="3 3" />
    </g>
  );
}

function AdminScene() {
  return (
    <g>
      <rect x="54" y="36" width="44" height="58" rx="3" fill="rgba(255,255,255,0.12)" stroke={IV} strokeOpacity="0.45" />
      <path d="M62 50H90M62 58H90M62 66H84M62 74H88" stroke={IV} strokeOpacity="0.5" strokeWidth="1.6" strokeLinecap="round" />
      <polygon points="100,48 150,20 200,48" fill="rgba(255,255,255,0.1)" stroke={IV} strokeWidth="2.4" strokeLinejoin="round" />
      <polygon points={starPoints(150, 37, 6)} fill={GD} />
      <rect x="100" y="48" width="100" height="7" fill={IV} opacity="0.85" />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={106 + i * 20} y="58" width="8" height="46" rx="1" fill={IV} opacity="0.78" />
      ))}
      <rect x="96" y="106" width="108" height="6" fill={IV} opacity="0.85" />
      <rect x="90" y="114" width="120" height="6" fill={IV} opacity="0.9" />
      <g transform="rotate(-14 206 94)">
        <circle cx="206" cy="94" r="22" fill="rgba(226,134,90,0.12)" stroke={TC} strokeWidth="3" />
        <circle cx="206" cy="94" r="16" fill="none" stroke={TC} strokeWidth="1.2" />
        <polygon points={starPoints(206, 94, 9)} fill={TC} />
      </g>
    </g>
  );
}

function JudicialScene() {
  return (
    <g>
      <g stroke={GD} strokeWidth="3" strokeLinecap="round" fill="none">
        <path d="M150 24V112" />
        <path d="M112 40Q150 29 188 40" />
        <path d="M114 40L102 76M114 40L126 76M186 40L174 76M186 40L198 76" strokeWidth="1.4" />
      </g>
      <circle cx="150" cy="21" r="4.5" fill={GD} />
      <path d="M98 76Q114 94 130 76Z" fill={GD} opacity="0.92" />
      <path d="M170 76Q186 94 202 76Z" fill={GD} opacity="0.92" />
      <rect x="132" y="111" width="36" height="6" rx="1" fill={GD} />
      <rect x="122" y="118" width="56" height="6" rx="1" fill={GD} />
      <ellipse cx="62" cy="124" rx="28" ry="6" fill={IV} opacity="0.5" />
      <g transform="translate(62 96) rotate(-38)">
        <rect x="-3.5" y="2" width="7" height="44" rx="3" fill="#d79a68" />
        <rect x="-18" y="-12" width="36" height="20" rx="4" fill={TC} />
        <rect x="-21" y="-14" width="5" height="24" rx="2" fill="#c06a43" />
        <rect x="16" y="-14" width="5" height="24" rx="2" fill="#c06a43" />
      </g>
    </g>
  );
}

function EnglishScene() {
  return (
    <g>
      <g fill="none" stroke={TQ} strokeWidth="1.8" opacity="0.85">
        <circle cx="168" cy="72" r="42" fill="rgba(255,255,255,0.05)" />
        <ellipse cx="168" cy="72" rx="17" ry="42" />
        <ellipse cx="168" cy="72" rx="31" ry="42" />
        <path d="M126 72H210M132 52H204M132 92H204" />
      </g>
      <path d="M94 22h56a8 8 0 0 1 8 8v22a8 8 0 0 1-8 8h-34l-12 10v-10h-10a8 8 0 0 1-8-8V30a8 8 0 0 1 8-8Z" fill={IV} />
      <text x="122" y="48" textAnchor="middle" fontSize="18" fontWeight="700" fill={NIGHT}>
        Aa
      </text>
      <path d="M186 88h40a7 7 0 0 1 7 7v18a7 7 0 0 1-7 7h-8v9l-11-9h-21a7 7 0 0 1-7-7V95a7 7 0 0 1 7-7Z" fill={GD} />
      <text x="206" y="111" textAnchor="middle" fontSize="18" fontWeight="700" fill={NIGHT}>
        §
      </text>
    </g>
  );
}

function GenericScene() {
  return (
    <g>
      <polygon points={starPoints(160, 70, 50)} fill="rgba(255,255,255,0.06)" stroke={GD} strokeWidth="2" strokeLinejoin="round" />
      <polygon points={starPoints(160, 70, 50, 38, 8, 22.5)} fill="none" stroke={GD} strokeOpacity="0.5" strokeWidth="1.2" strokeLinejoin="round" />
      <g transform="translate(136 46) scale(2)" fill="none" stroke={IV} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 5v16" />
        <path d="M20.001 19A2 2 0 0022 17V5a2 2 0 00-1.999-2L16 3.002A5 5 0 0012 5a5 5 0 00-4-2H4a2 2 0 00-2 2v12a2 2 0 001.999 2H8a5 5 0 014 2 5 5 0 014-2z" />
      </g>
    </g>
  );
}

const SCENES: Record<SubjectTheme, () => React.ReactElement> = {
  cyber: CyberScene,
  finance: FinanceScene,
  criminal: CriminalScene,
  admin: AdminScene,
  judicial: JudicialScene,
  english: EnglishScene,
  generic: GenericScene,
};

/** The central object of each scene, for narrow or small boxes (x, y, width, height in scene units). */
const FOCUS: Record<SubjectTheme, string> = {
  cyber: "90 12 100 116",
  finance: "128 34 110 92",
  criminal: "96 20 140 116",
  admin: "88 14 128 110",
  judicial: "92 12 116 116",
  english: "86 18 150 114",
  generic: "104 14 112 112",
};

/** The theme's scene alone (240×140), aligned to the right of its box; `compact` shows only its central object, centred. */
export function SubjectScene({ theme, compact, className }: { theme: SubjectTheme; compact?: boolean; className?: string }) {
  const Scene = SCENES[theme];
  return (
    <svg
      viewBox={compact ? FOCUS[theme] : "0 0 240 140"}
      preserveAspectRatio={compact ? "xMidYMid meet" : "xMaxYMid meet"}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <Scene />
    </svg>
  );
}

/** Banner for cards and headers: majolica ground, girih lattice, the subject's scene and an optional code label. */
export function SubjectBanner({ theme, label, compact, className }: { theme: SubjectTheme; label?: string; compact?: boolean; className?: string }) {
  return (
    <div className={cn("relative overflow-hidden", className)} style={{ background: THEME_STYLE[theme].ground }} aria-hidden="true">
      <div className="pattern-girih absolute inset-0 opacity-[0.16]" style={{ ["--pattern-ink" as string]: GD }} />
      {compact ? (
        <SubjectScene theme={theme} compact className="absolute inset-0 h-full w-full p-3 pb-4" />
      ) : (
        <SubjectScene theme={theme} className="absolute inset-y-0 right-0 h-full w-auto max-w-full py-2 pr-2" />
      )}
      {label && <span className="absolute left-4 bottom-3 font-serif text-2xl font-bold tracking-wide text-[#fbf3df]/90 drop-shadow-sm">{label}</span>}
      <div className="tile-strip absolute inset-x-0 bottom-0 h-[6px]" />
    </div>
  );
}

/** Small eight-pointed medallion with the subject's symbol, for lists. */
export function SubjectEmblem({ theme, size = 36, className }: { theme: SubjectTheme; size?: number; className?: string }) {
  const { emblem, icon: Icon } = THEME_STYLE[theme];
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size, clipPath: OCTAGRAM_CLIP, background: emblem }}
      aria-hidden="true"
    >
      <Icon className="text-[#fbf3df]" style={{ width: size * 0.48, height: size * 0.48 }} strokeWidth={1.8} />
    </span>
  );
}

"use client";

import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Compass,
  Feather,
  FileStack,
  FileText,
  GraduationCap,
  Hourglass,
  Landmark,
  Library,
  MessageSquareText,
  Scale,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { createElement } from "react";
import type { SubjectTheme } from "@/lib/subject-theme";
import { starPoints } from "./geometry";
import { SubjectScene } from "./subject-art";

/** Which emblem each section of the app shows in its header. First match wins. */
const SECTIONS: [RegExp, LucideIcon][] = [
  [/^\/dashboard/, Landmark],
  [/^\/students/, Users],
  [/^\/groups/, GraduationCap],
  [/^\/subjects/, BookOpen],
  [/^\/assignments/, Feather],
  [/^\/submissions/, FileStack],
  [/^\/grading/, Scale],
  [/^\/tests|^\/my\/tests/, Hourglass],
  [/^\/integrity/, ShieldCheck],
  [/^\/materials/, Library],
  [/^\/reports/, BarChart3],
  [/^\/guide/, Compass],
  [/^\/settings/, Settings],
  [/^\/my\/feedback/, MessageSquareText],
  [/^\/my/, ScrollText],
  [/^\/search/, Search],
  [/^\/files/, FileText],
];

export function sectionIcon(pathname: string): LucideIcon {
  return SECTIONS.find(([re]) => re.test(pathname))?.[1] ?? ClipboardCheck;
}

const GD = "#efc15a";
const IV = "#fbf3df";

/**
 * Header artwork: a large girih rosette, a pishtaq (portal) with a pointed arch
 * and the section's emblem in a medallion — or, on subject-related pages, the
 * subject's own scene. Purely decorative.
 */
export function HeroArt({ subject, className }: { subject?: SubjectTheme; className?: string }) {
  const pathname = usePathname() ?? "";
  // A static lookup table of icon components, not a component created during render.
  const emblem = createElement(sectionIcon(pathname), { x: 228, y: 84, width: 56, height: 56, color: IV, strokeWidth: 1.35 });
  return (
    <svg viewBox="0 0 360 200" preserveAspectRatio="xMaxYMid slice" className={className} aria-hidden="true" focusable="false">
      <g fill="none" stroke={GD} strokeLinejoin="round">
        <polygon points={starPoints(300, 100, 130, 100, 8, 0)} strokeOpacity="0.22" strokeWidth="1.2" />
        <polygon points={starPoints(300, 100, 130, 100, 8, 22.5)} strokeOpacity="0.22" strokeWidth="1.2" />
        <circle cx="300" cy="100" r="76" strokeOpacity="0.18" strokeWidth="1" />
        <polygon points={starPoints(300, 100, 60, 46, 8, 22.5)} strokeOpacity="0.2" strokeWidth="1" />
      </g>
      {subject ? (
        <g>
          <rect x="128" y="14" width="224" height="172" rx="14" fill="rgba(255,255,255,0.05)" stroke={GD} strokeOpacity="0.35" />
          <svg x="132" y="22" width="216" height="156" viewBox="0 0 240 140" preserveAspectRatio="xMidYMid meet">
            <SubjectScene theme={subject} />
          </svg>
        </g>
      ) : (
        <g>
          <rect x="196" y="16" width="120" height="200" fill="rgba(255,255,255,0.04)" stroke={GD} strokeOpacity="0.5" strokeWidth="1.4" />
          <rect x="203" y="23" width="106" height="200" fill="none" stroke={GD} strokeOpacity="0.25" strokeWidth="0.8" strokeDasharray="2 3" />
          <path d="M218 210V98Q218 54 256 36Q294 54 294 98V210" fill="rgba(255,255,255,0.06)" stroke={GD} strokeOpacity="0.85" strokeWidth="2" />
          <circle cx="256" cy="112" r="33" fill="rgba(19,35,92,0.55)" stroke={GD} strokeOpacity="0.7" strokeWidth="1.4" />
          {emblem}
          {[
            [176, 40, 6],
            [338, 172, 5],
            [176, 168, 4],
            [338, 30, 4],
          ].map(([x, y, r]) => (
            <polygon key={`${x}-${y}`} points={starPoints(x, y, r)} fill={GD} fillOpacity="0.6" />
          ))}
        </g>
      )}
    </svg>
  );
}

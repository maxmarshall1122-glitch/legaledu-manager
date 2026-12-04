# CodeCourt

**CodeCourt** (code + court: where cyber law is argued) is a teaching platform for a
university cyber-law lecturer: students and groups,
six subject areas, assignments with rubrics, electronic submissions, grading
and feedback with revision tracking, **server-side 40-point mini-tests with
anti-cheating rules (including kazus questions) and a "one test every 3 weeks"
plan**, **classroom debates** (the lecturer posts a motion during the lesson,
students take sides, argue, rebut and vote), presentation uploads with
**Canva / Google Slides / Prezi links**, an **AI assistant** for students and
the lecturer, rotating **motivational quotes** (Uzbek, Russian, English and
famous jurists) for students, academic-integrity checks, teaching materials,
reports/exports, optional AI-assisted review (Anthropic Claude / Google
Gemini), sign-in with email/password or **Google**, and a full
**Uzbek (default) / English** interface.

> **Two modes.** With Supabase configured, the app uses PostgreSQL, Supabase
> Auth and a private Storage bucket, protected by row-level security. Without
> it, the app runs in **demo mode**: fictional sample data in a local JSON file
> and a private local folder, with a banner on every page saying so. Demo mode
> is for evaluation only — it is not a production database.

## Quick start (demo mode, ~2 minutes)

Requirements: Node.js ≥ 20.9 (tested on 22), npm.

```bash
npm install
npm run dev            # http://localhost:3000
```

Sign in with a fictional account (password `demo-2026`, override with `DEMO_PASSWORD`):

| Account | Role |
|---|---|
| `lecturer@demo.codecourt.local` | Lecturer |
| `admin@demo.codecourt.local` | Administrator |
| `student1@demo.codecourt.local` | Student (group LAW-101) |
| `student2@demo.codecourt.local` | Student (group LAW-102) |

All people, records, texts and grades in demo mode are invented. Reset them
from **Settings → Reset demo data**, or `npm run demo:reset`.

The **Google orqali kirish / Sign in with Google** button in demo mode opens a
labelled *simulation* (nothing is sent to Google). Choose *Bekzod Aliyev
(fictional)* to see a first sign-in link an account to an existing student
record. The demo also contains mini-tests: as `student1`, open **Mening
testlarim / My tests** and take the open Cyber Law test. As the lecturer, see
**Mini-tests**, the **3-week plan** and the **Integrity** report.

## Features

| Area | What you can do |
|---|---|
| Dashboard | Live counts (students, groups, active assignments, submitted, awaiting review, revision, graded), average final score (approved grades only), upcoming deadlines, follow-ups; charts: workload by subject, submissions by status, grading progress (each with a data table). Shortcuts to create/upload/review. |
| Students | CRUD with confirmation, anonymised student IDs (unique, case-insensitive), groups, enrollment status, search/filter/sort/pagination, per-student progress. Deleting a student removes their submissions, grades and files. |
| Groups | CRUD, membership management, linked subjects. |
| Subjects | Six predefined (Cyber Law; English Language and Legal English; Judicial Power; Administrative Law; Financial Law; Criminal Law) plus custom; bilingual names/descriptions, assigned groups, assignments, materials and statistics. |
| Assignments | Draft → publish → archive; target groups, language (uz/en, independent of UI), type, issue date, deadline, max score, editable weighted rubric (default 25/20/20/15/10/10), reference materials, bilingual templates, student-view preview, per-student progress matrix. |
| Submissions | PDF/DOCX/PPTX/TXT, multiple files, plus up to 5 **https links** to an online presentation or document (Canva, Google Slides/Docs/Drive, PowerPoint/OneDrive, Prezi, Gamma, Figma, YouTube…; a file *or* a link is required; links are validated server-side: https only, no IP addresses, local hosts, credentials or non-standard ports; opened with `noopener noreferrer`), multiple files, server-side validation (extension, MIME, file signature, zip-bomb and macro checks, size/count limits), versioned resubmissions (earlier versions kept), late flag, safe preview (sandboxed PDF / extracted text), access-controlled downloads, follow-up notes. |
| Grading | Rubric scores with live, validated total; per-criterion comments; strengths, improvements, student feedback (bilingual templates); draft → approve / request revision with deadline; manual final override with mandatory reason; change approved grades with reason; full grade history + audit log. |
| AI review | Optional Claude/Gemini suggestion per submission, stored separately as a *pending suggestion*; copy into the form, edit, approve or reject. Never auto-grades, never shown to students, no plagiarism/AI-authorship verdicts. |
| Materials | Files or https links per subject/assignment; staff-only or student-visible. |
| Reports | Assignment register, submission status, outstanding work, grade summary, per-student progress, subject performance; filters by subject/group/assignment/status/date; CSV and Excel-compatible (UTF-8 BOM) exports with formula-injection protection. Missing data shows as “—”/empty, never 0. |
| Search | Global search across student IDs/names, assignments, subjects and filenames — limited to what the user may see. |
| Student portal | Published assignments for the student's groups, instructions, materials, upload/resubmit, own files and links, released feedback and approved scores only. |
| Debates | The lecturer posts a motion in class (16 ready-made cyber-law motions, or their own), picks groups, side names and the speaking time, and opens it. Students choose a side (or the lecturer deals sides at random, balanced), post arguments and rebuttals to the other side; the lecturer stars strong points and hides off-topic ones; then voting, then results. A projector view (**Jonli ekran**) shows the motion, a speaker timer, the vote bar and both columns, refreshing itself. Classmates appear as “Aziza T.”; vote totals reach students only after closing. |
| AI assistant | **AI yordamchi** for students (explains, helps prepare debates and checks the logic of the student's own argument; does not write graded work; paused during a running mini-test) and for the lecturer (debate motions, case studies, explanations, rubric ideas). Server-side only (no keys in the browser), nothing stored, common personal identifiers (emails, phone, passport and personal numbers) removed before sending, per-minute and daily limits; without a configured key it says so instead of answering. |
| Motivation | On every visit a student sees a rotating quote strip under the header, a “quote for this visit” card and a slow ticker at the bottom: jurists (Lessig, Lincoln, Holmes, Brandeis, Ginsburg, Mandela, Cicero, Ulpian…), Uzbek and Russian proverbs and CodeCourt's own lines about effort and competition, each with an Uzbek/English translation. Pausable, respects reduced motion, hidden during tests and in print. |
| Mini-tests | 40-point tests per subject and group: single/multiple/true-false questions, **kazus** (case) questions graded automatically or written answers graded by the lecturer; random draw per topic, shuffled options, one question at a time from the server, server-side timing, forward-only; violations (tab/window switch, fullscreen exit, reload, second window, devtools/screenshot/print keys) cancel the attempt → restart → lock after N; reading lens and watermark; results, CSV export, unlock/retake, release of results; JSON import (including the earlier HTML test format). See [docs/MINI-TESTS.md](docs/MINI-TESTS.md). |
| 3-week plan | Semester split into 21-day windows; grid of done / planned / due / missed per subject and group; one click creates 40-point drafts; dashboard warnings. |
| Integrity | Honour pledge before every student upload; similarity indicators (MinHash over extracted text) within an assignment and byte-identical files across assignments; staff-only, never a verdict. |
| Sign-in | Email/password and/or Google (Supabase OAuth, PKCE); optional student email-domain allow-list; first Google sign-in links the account to the student record with the same verified email. See [docs/GOOGLE-SIGN-IN.md](docs/GOOGLE-SIGN-IN.md). |
| Guide | In-app bilingual guide (**Qoʻllanma**) explaining mini-tests, anti-cheating limits, kazus, the plan, integrity checks and Google sign-in. |
| Settings | Language, theme, profile, backend/AI/upload/sign-in/mini-test status, privacy & retention info, audit log, demo reset. |

## Design

“Kod va Qonun” (Code and Law): a terminal-and-statute look built for cyber law.

- **Palette.** Cool drafting paper with an engineering grid, ink panels, an
  ultramarine primary and an acid-lime signal colour. Lime is only ever a fill
  under ink text. Light and dark themes; every text pair is checked against
  WCAG 2.2 AA in `tests/design.test.ts`.
- **Shapes.** Bevelled corners with the CSS `corner-shape: bevel` property
  (plain small radii where a browser does not support it yet), registration
  ticks on cards, floating “island” sidebar and header.
- **Cipher field.** The page header is an ink panel full of scrambling glyphs;
  cyber-law terms hidden in it (*shaxsga doir maʼlumot*, *elektron imzo*,
  *raqamli dalil*…) “decrypt” in lime where the pointer passes. Page titles
  decrypt once when they appear. Both are static under *reduced motion*, and
  the accessible names never change.
- **Subject covers.** Each subject area gets a generative 1-bit cover: a
  mathematical field (signal rings, a bar chart, fingerprint ridges, a
  colonnade, a sunburst, waves) plus the subject's line motif, reduced to three
  colours with 8×8 Bayer dithering on a canvas. Subjects added later are matched
  by name, or get a generic cover.
- **Command palette.** Ctrl/⌘ + K: jump to any section, switch theme or
  language, or search. Apostrophe-insensitive (*oqituvchi* = *oʻqituvchi*).
- **Type.** Unbounded (display), Onest (text) and Red Hat Mono (labels), all
  bundled and all with the Uzbek letters ʻ and ʼ.

All artwork is generated in the browser (`src/components/art/`): no image files
and no external requests. The mini-test screen stays plain: no grid, no moving
cipher, no command palette.

## Architecture

```
src/
  app/                 Next.js App Router pages, server actions, route handlers
    (app)/…            authenticated UI (staff pages + /my student portal)
    actions/           server actions → services (re-authenticate every call)
    api/files|materials|reports   access-controlled downloads and CSV export
  lib/
    services/          business rules + authorization (single source of truth)
    db/                Repo interface: SupabaseRepo (RLS) | MemoryRepo/FileRepo (tests/demo)
    storage/           FileStorage: Supabase private bucket | local private folder
    ai/                provider abstraction (Anthropic, Gemini) + prompts
    files/             upload validation and text extraction
    auth/              Supabase Auth / signed demo session
  i18n/                en.ts, uz.ts (type-checked parity), templates.ts
supabase/migrations/   schema, RLS, storage policies, reference data
supabase/setup.sql     all migrations in one file for the SQL Editor (npm run db:bundle)
tests/                 Vitest (services, security, i18n, CSV, AI) + tests/db (real PostgreSQL + RLS)
e2e/                   Playwright browser tests
scripts/               seed-supabase, retention, reset-demo, bundle-sql, check-backend
```

Every page, server action and route handler resolves the session on the
server and calls a service that authorizes the action. In Supabase mode the
database enforces row-level security as an independent second layer.

Stack: Next.js 16 · React 19 · TypeScript 5.9 · Tailwind CSS 4 · Radix UI · Unbounded + Onest + Red Hat Mono (bundled fonts)
primitives · React Hook Form + Zod 4 · Recharts 3 · Supabase (supabase-js 2,
@supabase/ssr) · @anthropic-ai/sdk · @google/genai · Vitest 5 · Playwright.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` / `build` / `start` | Develop / production build / serve |
| `npm run check` | Typecheck + lint + unit/integration tests |
| `npm test` | Vitest (includes PostgreSQL RLS tests when PostgreSQL is available) |
| `npm run test:e2e` | Production build + Playwright browser tests (demo mode, isolated data dir) |
| `npm run backend:check` | Check a live Supabase backend (keys, tables, access rules, private bucket, lecturer account); never prints keys |
| `npm run db:bundle` | Rebuild `supabase/setup.sql` from the migrations |
| `npm run demo:reset` | Delete local demo data |
| `npm run seed:supabase -- --confirm-fictional` | Load fictional demo data into a *non-production* Supabase project |
| `npm run retention [-- --apply]` | Data-retention purge (dry run by default) |

## Documentation

- [docs/BACKEND.md](docs/BACKEND.md) — the backend in plain Uzbek: one-file database setup (`supabase/setup.sql`), keys, first lecturer, backend check
- [docs/SUPABASE.md](docs/SUPABASE.md) — connecting Supabase (database, auth, storage, roles)
- [docs/MINI-TESTS.md](docs/MINI-TESTS.md) — mini-tests, anti-cheating (and its limits), the 3-week plan, question-bank import
- [docs/GOOGLE-SIGN-IN.md](docs/GOOGLE-SIGN-IN.md) — Google sign-in setup (Uzbek and English)
- [docs/AI-PROVIDERS.md](docs/AI-PROVIDERS.md) — configuring Claude and Gemini
- [docs/PRIVACY-AND-RETENTION.md](docs/PRIVACY-AND-RETENTION.md) — institutional privacy, retention and deletion
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — running locally and deploying securely
- [docs/TESTING.md](docs/TESTING.md) — test suites and latest results
- [docs/LIMITATIONS.md](docs/LIMITATIONS.md) — known limitations and unfinished integrations
- [.env.example](.env.example) — all environment variables (no secrets)

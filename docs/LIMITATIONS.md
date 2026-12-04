# Known limitations and unfinished integrations

Stated plainly so nothing is mistaken for a capability that was not verified.

## Not verified against live external services

- **Supabase**: no project credentials were available. The SQL migrations,
  RLS and storage policies were run against PostgreSQL 16 with stand-ins for
  Supabase's `auth`/`storage` schemas (18 automated tests, including mini-test
  RLS, cascades and Google account linking). The
  `SupabaseRepo`, `SupabaseFileStorage`, Supabase sign-in flow, session
  refresh in `proxy.ts` and `scripts/seed-supabase.ts` compile and follow the
  documented supabase-js / @supabase/ssr APIs, but have **not** been run
  against a real project. Test on a staging project first.
- **Claude / Gemini**: no API keys were available; no live AI calls were made.
  The workflow (authorization, extraction, prompt, validation, storage,
  approve/reject, error mapping, limits) is tested with a fake provider.
  The AI assistant is tested with a fake provider, and its full request path
  (browser → server action → Anthropic SDK → HTTP) was run against a local
  mock of the Messages API; answer quality with a real model is untested.
  `GEMINI_MODEL` defaults to `gemini-2.5-pro`; set it to a model your account
  offers.

- **Google sign-in**: no Google OAuth client or Supabase project was
  available, so the real Google flow (`/auth/callback`, PKCE code exchange) has
  **not** been run end to end. The rules applied after sign-in were tested:
  domain allow-list (unit tests), `link_my_student()` (PostgreSQL tests) and
  first-sign-in linking (in the demo simulation, e2e). Try it on a staging
  project first.

## Functional limitations

- **Anti-cheating has limits** (see [MINI-TESTS.md](MINI-TESTS.md#honest-limits)):
  - The server-side rules cannot be bypassed: no answer keys in the browser,
    random draw, server timing, forward-only, one tab per attempt and locking.
  - Browser-side detection (tab switching, fullscreen, shortcut keys) is best
    effort.
  - A browser cannot detect a second device, paper notes or another person.
    Supervise high-stakes tests.
  - iOS has no fullscreen API for web pages.
- **Similarity indicators** compare extracted text (MinHash over 5-word
  shingles) within an assignment, plus byte-identical files across
  assignments. They do not search the internet. Scanned PDFs without a text
  layer cannot be compared. A high value is a reason to read both works, not
  a plagiarism finding.
- **Mini-test timing** depends on the server clock; question deadlines allow 3
  seconds for network delay. Written kazus answers count only after the
  lecturer grades them.

- **No email or external notifications.** Publishing an assignment makes it
  visible in the student portal only; nothing is emailed.
- **Single-lecturer authorization model.** All staff (lecturer/admin) can
  access all academic records. Per-lecturer ownership of subjects is not
  implemented (would require an owner column and narrower RLS policies).
- **Students submit one submission per assignment** (with any number of
  versions and up to `MAX_FILES_PER_SUBMISSION` files per version). Group
  submissions are not supported.
- **Students may replace work while status is “Submitted”** and after a
  revision request; once review starts they cannot.
- **Preview** shows PDFs in the browser viewer and DOCX/PPTX/TXT as extracted
  plain text (formatting, images and tables are not rendered). Scanned PDFs
  without a text layer have no text preview and can't be AI-reviewed (no OCR).
- **Excel export** is a UTF-8-BOM CSV that Excel opens correctly; native
  `.xlsx` is not produced.
- **Rate limiting** is in-memory per server instance (this includes the AI
  assistant's per-minute and daily limits).
- **Debates refresh by polling** (every 5–10 s), not by live sockets. The
  speaker timer runs in the projector's browser only. Without
  `SUPABASE_SERVICE_ROLE_KEY`, students in a live deployment see the debate but
  not classmates' names or the final vote totals.
- **Submission links** are stored as typed; CodeCourt does not fetch or
  check the linked page (a deleted or private Canva design shows as a broken
  link only when opened). Unknown sites are labelled “Unknown site”.
- **Demo mode** stores data in a JSON file without cross-process locking. On
  serverless hosts (Vercel) each instance keeps its own copy: seed data is
  identical everywhere, but edits may not be visible on another instance and
  reset on redeploy. This includes mini-test attempts: an attempt started on one
  instance is not visible on another, so on Vercel a demo test can stop with an
  error if a later request is served by a different instance.
  Use a single-instance host (e.g. Render) for a steadier demo.
- **Accessibility**: semantic structure, labels, focus states, keyboard
  dialogs (Radix), chart data tables and contrast-checked chart colors are in
  place; no formal WCAG audit or screen-reader testing was performed.
- **Translations**: Uzbek (Latin script) strings were written for this build
  and should be reviewed by a native speaker for institutional terminology.
  Cyrillic Uzbek is not provided.
- A student who is redirected away from a staff page receives an HTTP 200
  with a client-side redirect (Next.js streaming behaviour) rather than a 307;
  no staff data is rendered.

## Dependency audit

`npm audit` reports advisories in transitive dependencies (`braces`,
`sprintf-js`) pulled in by tooling and document-parsing libraries. They are
not reachable with user-controlled input in this app's code paths, but review
and update dependencies regularly.

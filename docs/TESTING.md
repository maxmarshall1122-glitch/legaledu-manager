# Testing and latest results

Last full run on 2026-12-04 (Next.js 16.4.6) in the build environment (Node 22, PostgreSQL 16, Chromium). These are the actual results of the final run, not estimates.

| Check | Command | Result |
|---|---|---|
| Type checking | `npm run typecheck` | ✅ 0 errors |
| Lint (eslint-config-next 16) | `npm run lint` | ✅ 0 errors, 0 warnings |
| Unit + integration + PostgreSQL RLS | `npm test` | ✅ 188 passed, 0 failed (19 files) |
| Production build | `npm run build` | ✅ succeeded, 0 warnings |
| Browser end-to-end (Playwright, Chromium, production server, demo mode) | `npm run test:e2e` | ✅ 15 passed, 0 failed |

## Coverage of the acceptance criteria

| Requirement | Where it is tested |
|---|---|
| Authentication & authorization | `auth.test.ts` (session signing/tampering/expiry; students blocked from every staff service), `db/schema-rls.test.ts`, e2e 1 & 5 |
| Creating and editing students | `students.test.ts`, e2e 3 |
| Creating assignments | `assignments.test.ts`, e2e 4 |
| Uploading and accessing authorized files | `files.test.ts`, e2e 5 |
| Preventing unauthorized file access | `files.test.ts` (other student → not found; staff-only materials), `db/schema-rls.test.ts` (storage policies) |
| Rubric totals | `grading.test.ts` (default, weighted, scaled) |
| Preventing invalid scores | `grading.test.ts`, `db/schema-rls.test.ts` (DB triggers), e2e 6 |
| Approving/changing grades with audit trail | `grading.test.ts`, e2e 6 |
| Student privacy boundaries | `files.test.ts`, `grading.test.ts`, `reports.test.ts` (search), `db/schema-rls.test.ts` |
| Uzbek and English localization | `i18n.test.ts` (key parity, placeholders, no missing keys in source), e2e 2 |
| Search and filtering | `students.test.ts`, `reports.test.ts`, e2e 3 |
| CSV export | `reports.test.ts` (formula injection, quoting, BOM, missing ≠ 0), e2e 7 |
| Missing AI credentials | `ai.test.ts`, e2e 6 (setup message shown) |
| Presentations as files or links (Canva, Google Slides, Prezi…): https only, no local/IP hosts, a file or a link required, never visible to other students | `links.test.ts`, `db/schema-rls.test.ts` (submission links), e2e 13 |
| Debates: motion posted in class, draft → open → voting → closed, balanced random sides, arguments and rebuttals to the other side only, starring/hiding, one vote per student, totals only after closing, short names | `debates.test.ts`, `db/schema-rls.test.ts` (two debate tests), e2e 14 |
| AI assistant: server-side only, honest without a key, no identity or platform data sent, identifiers redacted, paused during a running mini-test, per-minute/daily limits, safe answer rendering | `assistant.test.ts`, e2e 15 (no key in the browser was checked separately against a local mock of the Messages API) |
| Motivational quotes for students (Uzbek, Russian, English, jurists), rotation, hidden on test pages | `quotes.test.ts`, e2e 13 |
| Brand: an English name without “lex”/“pex” | `design.test.ts` |
| Mini-tests: no answer keys in the browser, random per-topic draw, server timing, forward-only, one tab per attempt | `mini-tests.test.ts`, e2e 9 |
| Mini-tests: violation → cancelled attempt → restart → lock → lecturer unlock / retake | `mini-tests.test.ts`, e2e 9 & 10 |
| Mini-tests: kazus (auto-graded case and written case graded by the lecturer), scaling to 40 points, results release | `mini-tests.test.ts`, e2e 9 |
| Mini-tests: students cannot read questions/attempts/violations; violation log undeletable; test deletion cascades | `db/schema-rls.test.ts` |
| "At least one mini-test every 3 weeks" plan | `mini-tests.test.ts` (windows, classification, draft planner, seeded semester) |
| Integrity pledge and similarity indicators (staff-only) | `integrity.test.ts`, e2e 5 |
| Google sign-in rules: email-domain allow-list, verified-email account linking, demo simulation | `integrity.test.ts` (domains), `db/schema-rls.test.ts` (`link_my_student`), e2e 11 |
| One-file database setup (`supabase/setup.sql`) | `backend.test.ts` (in sync with the migrations, one transaction), `db/schema-rls.test.ts` (the whole suite runs on `setup.sql`) |
| Backend check (Settings and `npm run backend:check`) | `backend.test.ts` (emulated Supabase API: healthy project, setup not run, missing migration, public bucket, anonymous read, secret key in the public variable, unreachable), e2e 8 (demo mode says so) |
| Design: CodeCourt tokens, subject covers, cipher field, command palette | `design.test.ts` (WCAG 2.2 AA contrast of every text pair in light and dark themes and on the ink panels; subject themes; 8×8 Bayer dithering; cipher-term layout; apostrophe-insensitive palette search; brand name), e2e 12 |

The PostgreSQL suite starts a temporary local cluster if PostgreSQL binaries are installed, or uses `TEST_DATABASE_URL` (as in `.github/workflows/ci.yml`). Without either, it is skipped — not faked.

Not tested here (no credentials available): live Supabase project (the backend check has only been run against an emulated API and with empty settings), the real Google OAuth round trip, live Anthropic/Gemini calls (the AI assistant request path was run only against a local mock of the Messages API). See [LIMITATIONS.md](LIMITATIONS.md).

## Unit / integration tests

**tests/ai.test.ts**

- ✅ AI providers without credentials > are reported as not configured and return no client
- ✅ AI providers without credentials > requesting a review fails gracefully with a setup message and changes nothing
- ✅ AI providers without credentials > a configured key yields a provider without making any network call
- ✅ AI review workflow (fake provider) > stores a pending suggestion separate from the review, with a validated provisional total
- ✅ AI review workflow (fake provider) > students cannot request reviews or see suggestions
- ✅ AI review workflow (fake provider) > rejects malformed or out-of-range model output
- ✅ AI review workflow (fake provider) > maps provider failures (timeout, rate limit, auth) to safe messages
- ✅ AI review workflow (fake provider) > enforces a per-user daily limit
- ✅ AI review workflow (fake provider) > neutralises prompt-injection attempts that try to forge delimiter tags
- ✅ AI review workflow (fake provider) > lecturer can approve after editing (marked edited) or reject; student never sees AI data
- ✅ AI review workflow (fake provider) > truncates very long documents to the configured limit and records it

**tests/assignments.test.ts**

- ✅ assignments > creates a draft with default rubric (25/20/20/15/10/10) and a generated code
- ✅ assignments > publishing requires target groups and a deadline
- ✅ assignments > rejects deadline before issue date and empty rubric
- ✅ assignments > edits rubric criteria (add/update/remove) but refuses to remove scored criteria
- ✅ assignments > student view: only published assignments for the student's own groups
- ✅ assignments > student view hides staff-only materials

**tests/assistant.test.ts**

- ✅ AI assistant > is honest when no provider is configured: no fake answers
- ✅ AI assistant > answers students with the study prompt and sends no identity or platform data
- ✅ AI assistant > uses the teaching prompt for staff and shows them the provider
- ✅ AI assistant > is paused for a student with a mini-test in progress, but not for others
- ✅ AI assistant > can be switched off for students while staff keep it
- ✅ AI assistant > validates the conversation and the message size
- ✅ AI assistant > sends only the newest turns of a long chat, starting with a question
- ✅ AI assistant > rate limits per minute and per day
- ✅ AI assistant > maps provider failures to safe messages without leaking details
- ✅ assistant prompt helpers > redacts e-mails, phone numbers, passport and personal numbers but keeps ordinary text
- ✅ assistant prompt helpers > answers in the person's language and never claims access to platform data
- ✅ assistant answer rendering > renders lists, headings and bold safely, and never injects HTML

**tests/auth.test.ts**

- ✅ demo session tokens > round-trips a signed session
- ✅ demo session tokens > rejects tampered payloads, wrong secrets, garbage and expired tokens
- ✅ server-side authorization > students cannot call any staff service
- ✅ server-side authorization > lecturers and admins can use staff services

**tests/backend.test.ts**

- ✅ backend check > recognises key kinds without contacting anything
- ✅ backend check > passes every check on a correctly set-up project, and never returns a key
- ✅ backend check > new-style keys go only in the apikey header
- ✅ backend check > reports a fresh project where setup.sql was not run
- ✅ backend check > names the missing tables when a later migration was skipped
- ✅ backend check > fails when the file bucket is public or anonymous visitors can read rows
- ✅ backend check > refuses a secret key in the public variable before sending anything
- ✅ backend check > flags a public key used as the secret key and skips the checks that need it
- ✅ backend check > asks for the lecturer account when no staff profile exists
- ✅ backend check > reports an unreachable project instead of throwing
- ✅ backend check > rejects a malformed address
- ✅ supabase/setup.sql > is up to date with supabase/migrations (run `npm run db:bundle` after adding a migration)
- ✅ supabase/setup.sql > contains every migration once, inside one transaction

**tests/debates.test.ts**

- ✅ debates: lecturer flow > creates a draft that students cannot see, then opens it for the target group only
- ✅ debates: lecturer flow > validates input, follows the status flow and refuses student access to staff functions
- ✅ debates: lecturer flow > assigns sides at random but balanced, and assigned students cannot switch
- ✅ debates: students > join a side, post arguments and rebut only the other side; the side locks after posting
- ✅ debates: students > cannot argue outside the open phase; vote once while voting, and see totals only after closing
- ✅ debates: students > hidden arguments disappear for classmates but stay visible to their author and the lecturer
- ✅ debates: students > without the privileged reader a student still gets the debate, but no names or totals
- ✅ debates: demo data and helpers > seeds a debate in every state, with drafts hidden from students
- ✅ debates: demo data and helpers > shortens names for classmates

**tests/design.test.ts**

- ✅ design tokens meet WCAG AA contrast > light: text pairs reach 4.5:1 and graphics 3:1
- ✅ design tokens meet WCAG AA contrast > dark: text pairs reach 4.5:1 and graphics 3:1
- ✅ design tokens meet WCAG AA contrast > lime is only used under ink text, and the ink panels stay readable
- ✅ design tokens meet WCAG AA contrast > each subject cover keeps its motif and dots visible on its ground
- ✅ subject artwork > gives each predefined subject its own theme
- ✅ subject artwork > recognises subjects a lecturer adds later, in Uzbek or English, and falls back to a generic cover
- ✅ 1-bit dithered covers > uses a proper 8×8 Bayer matrix (64 distinct thresholds in (0, 1))
- ✅ 1-bit dithered covers > lights more pixels where the field is denser, and the motif line always wins
- ✅ 1-bit dithered covers > is deterministic and stays within 0..1 for every theme
- ✅ cipher field > hides real cyber-law terms in both languages, with proper Uzbek letters
- ✅ cipher field > lays terms out inside the grid, one per row at most, deterministically
- ✅ cipher field > shows the page location like a terminal prompt, shortening ids
- ✅ command palette search > ignores case and Uzbek apostrophe variants
- ✅ command palette search > ranks prefixes above substrings above subsequences and keeps order on ties
- ✅ brand > is called CodeCourt in both languages, an English name without “lex”, and points at cyber law
- ✅ brand > splits the wordmark where the second word starts

**tests/files.test.ts**

- ✅ upload validation (server-side) > accepts genuine PDF, DOCX, PPTX and TXT
- ✅ upload validation (server-side) > rejects disallowed extensions, spoofed content, wrong MIME, empty and oversized files
- ✅ upload validation (server-side) > rejects macro-enabled documents disguised as .docx
- ✅ upload validation (server-side) > sanitizes path traversal and control characters from display names
- ✅ upload validation (server-side) > extracts text for safe previews
- ✅ storage keys > only server-generated keys are accepted (path traversal impossible)
- ✅ submissions > student uploads to an assignment for their group; resubmission preserves earlier versions
- ✅ submissions > revision request → resubmission flips status to resubmitted
- ✅ submissions > students cannot upload for others, to other groups' assignments, or after grading
- ✅ submissions > rejects too many files and invalid files without storing anything
- ✅ submissions > staff can upload on behalf of a student; late uploads are flagged
- ✅ file access control > owner and staff can read; other students get not-found; access is audited
- ✅ file access control > students see only their own submissions in lists
- ✅ file access control > students cannot download staff-only teaching materials

**tests/grading.test.ts**

- ✅ rubric totals > default rubric: total is the plain sum
- ✅ rubric totals > custom weights and maximums scale to the assignment maximum
- ✅ rubric totals > rejects out-of-range, negative, missing and non-numeric scores
- ✅ rubric totals > final score may not exceed the maximum
- ✅ grading workflow > saving a draft records the provisional score, moves to under review and keeps feedback unreleased
- ✅ grading workflow > prevents invalid scores on the server
- ✅ grading workflow > approving records final grade, history and audit; releases feedback; then requires a reason to change
- ✅ grading workflow > manual final override with a reason is kept separate from the calculated total
- ✅ grading workflow > revision requests release feedback to the student and set a future deadline

**tests/i18n.test.ts**

- ✅ Uzbek / English localization > both languages define exactly the same keys, none empty
- ✅ Uzbek / English localization > placeholders match between languages
- ✅ Uzbek / English localization > Uzbek strings are actually translated (not copied English) for user-facing labels
- ✅ Uzbek / English localization > every status, type and enum value has a label in both languages
- ✅ Uzbek / English localization > every literal translation key used in the source exists (no missing strings)
- ✅ Uzbek / English localization > translates with interpolation and falls back safely
- ✅ Uzbek / English localization > assignment and feedback templates exist in both languages

**tests/integrity.test.ts**

- ✅ similarity fingerprints (indicator only) > scores identical, near-identical and unrelated texts sensibly
- ✅ similarity fingerprints (indicator only) > ignores case, punctuation and the different Uzbek apostrophes
- ✅ similarity fingerprints (indicator only) > does not fingerprint texts that are too short to compare
- ✅ integrity pledge on student uploads > requires the pledge from students and records when it was given
- ✅ integrity pledge on student uploads > checks access before the pledge, and staff uploads carry no pledge
- ✅ similarity report > flags the near-identical seeded essays for staff, never as a verdict
- ✅ similarity report > finds byte-identical files across different assignments
- ✅ similarity report > is staff-only
- ✅ Google sign-in email-domain allow-list > parses and normalises the configured list
- ✅ Google sign-in email-domain allow-list > accepts the domain and its subdomains only

**tests/links.test.ts**

- ✅ submission links: validation > accepts https links to presentation services and recognises the provider
- ✅ submission links: validation > does not trust look-alike domains
- ✅ submission links: validation > rejects scripts, plain http, credentials and local or internal addresses
- ✅ submission links: validation > normalises the URL, trims and caps the title, and drops duplicates
- ✅ submission links: upload > a student can hand in a presentation as a Canva link only, and it is kept per version
- ✅ submission links: upload > requires a file or a link, rejects unsafe links, and never shows one student's links to another

**tests/mini-tests.test.ts**

- ✅ question bank import (original HTML test format) > maps compact fields, topics and default weights
- ✅ question bank import (original HTML test format) > rejects broken JSON and invalid questions with reasons
- ✅ mini-test engine: integrity rules > draws per-topic random questions, one at a time, with no answer key sent to the browser
- ✅ mini-test engine: integrity rules > requires agreeing to the rules and an open window
- ✅ mini-test engine: integrity rules > is invisible to students of other groups and while in draft
- ✅ mini-test engine: integrity rules > is forward-only and time-limited per question on the server
- ✅ mini-test engine: integrity rules > binds the attempt to the starting tab (token) and treats a reload/second window as a violation
- ✅ mini-test engine: integrity rules > a violation cancels the attempt, the restart gets new random questions, and the 3rd violation locks the student
- ✅ mini-test engine: integrity rules > grades all-or-nothing, scales to 40 and allows one completed attempt
- ✅ mini-test engine: integrity rules > written kazus answers wait for the lecturer, then the score is recomputed
- ✅ mini-test engine: integrity rules > finishing early leaves unopened questions unanswered
- ✅ 3-week mini-test plan > splits the term into 21-day windows
- ✅ 3-week mini-test plan > adds a remainder of less than a week to the last window
- ✅ 3-week mini-test plan > classifies windows as done / planned / missing / due / upcoming
- ✅ 3-week mini-test plan > plans draft 40-point tests for uncovered windows and reports gaps
- ✅ fictional demo seed: mini-tests > contains a finished test with results, a locked student and graded written cases
- ✅ fictional demo seed: mini-tests > lets the demo student take the open Cyber law test end to end (with both kazus types)
- ✅ fictional demo seed: mini-tests > shows the upcoming English test to its group only and keeps it closed until it opens
- ✅ fictional demo seed: mini-tests > shows the 3-week plan for the seeded semester

**tests/quotes.test.ts**

- ✅ motivational quotes > have unique ids and short enough text for a one-line strip
- ✅ motivational quotes > mix English, Russian and Uzbek originals, plus jurists, proverbs and motivation lines
- ✅ motivational quotes > can be read in both interface languages
- ✅ motivational quotes > name a real person and a checkable source for every jurist, and no author for the platform's own lines
- ✅ motivational quotes > write Uzbek with ʻ and ʼ, never with ASCII or typographic apostrophes
- ✅ motivational quotes > rotate through every quote, wrapping in both directions
- ✅ motivational quotes > orders the ticker as a permutation that alternates kinds

**tests/reports.test.ts**

- ✅ CSV export > neutralises spreadsheet formula injection
- ✅ CSV export > quotes, escapes, keeps missing values empty and adds a BOM for Excel
- ✅ CSV export > export cells distinguish missing (empty) from zero
- ✅ reports > every report type builds from stored data
- ✅ reports > grade summary shows missing final scores as null, not 0
- ✅ reports > filters by status, group and subject
- ✅ reports > subject report covers all six predefined subjects with null averages where nothing is graded
- ✅ global search and list filters > staff search spans students, assignments, subjects and filenames
- ✅ global search and list filters > student search never reveals other students or their files
- ✅ global search and list filters > assignment and submission filters

**tests/retention.test.ts**

- ✅ data retention purge > dry run reports, real run deletes archived-assignment submissions and their files, and is audited
- ✅ data retention purge > keeps recent data and is staff-only

**tests/seed.test.ts**

- ✅ fictional demo seed > builds a consistent dataset through the real services
- ✅ fictional demo seed > dashboard figures are computed from records
- ✅ fictional demo seed > is deterministic: two instances seeding on the same day get identical IDs and files

**tests/students.test.ts**

- ✅ students > creates a student with group membership and an audit entry
- ✅ students > prevents duplicate student IDs (case-insensitive) on create and edit
- ✅ students > validates input on the server
- ✅ students > edits a student and replaces group memberships
- ✅ students > deleting a student removes their submissions, grades and stored files
- ✅ students > student profile lists progress across assignments
- ✅ search, filtering, sorting and pagination > filters by text, group, status and year
- ✅ search, filtering, sorting and pagination > sorts and paginates
- ✅ groups > manages members and rejects duplicate names

**tests/db/schema-rls.test.ts**

- ✅ Supabase schema + RLS on PostgreSQL > migrations create every table used by the app, with the six predefined subjects available as reference data
- ✅ Supabase schema + RLS on PostgreSQL > the fictional seed loads with all constraints satisfied (TS model ⇔ SQL schema)
- ✅ Supabase schema + RLS on PostgreSQL > new auth users always get the student role, regardless of client-supplied metadata
- ✅ Supabase schema + RLS on PostgreSQL > anonymous users cannot read any academic table
- ✅ Supabase schema + RLS on PostgreSQL > lecturer sees all records
- ✅ Supabase schema + RLS on PostgreSQL > a student sees only their own student record, submissions and files
- ✅ Supabase schema + RLS on PostgreSQL > a student never sees other students' grades, AI suggestions, rubric scores or grade history
- ✅ Supabase schema + RLS on PostgreSQL > a student sees only published assignments targeted at their groups, and no drafts
- ✅ Supabase schema + RLS on PostgreSQL > a student cannot submit on behalf of another student or tamper with lecturer fields
- ✅ Supabase schema + RLS on PostgreSQL > a student can create their own submission for a visible assignment (codes come from a sequence)
- ✅ Supabase schema + RLS on PostgreSQL > only an admin may change roles (no self-promotion)
- ✅ Supabase schema + RLS on PostgreSQL > grade history and audit logs are append-only
- ✅ Supabase schema + RLS on PostgreSQL > database rejects rubric scores above the criterion maximum and final scores above the assignment maximum
- ✅ Supabase schema + RLS on PostgreSQL > private storage: students can read only objects of their own submissions
- ✅ Supabase schema + RLS on PostgreSQL > mini-tests: students never read questions, answer keys, attempts or violation logs directly
- ✅ Supabase schema + RLS on PostgreSQL > mini-tests: violation logs cannot be deleted; deleting a whole test cascades, a used question cannot be deleted alone
- ✅ Supabase schema + RLS on PostgreSQL > Google sign-in linking: only a verified email links a student account to the matching student record
- ✅ Supabase schema + RLS on PostgreSQL > submission links: students see and add links only on their own submissions, https only
- ✅ Supabase schema + RLS on PostgreSQL > debates: students see their groups' debates (never drafts) and only their own sides and votes
- ✅ Supabase schema + RLS on PostgreSQL > debates: a student joins only open debates, argues only for their own side, and votes only while voting
- ✅ Supabase schema + RLS on PostgreSQL > deleting a student cascades to their submissions, reviews and grade history

## End-to-end tests (Playwright)

1. ✅ rejects wrong password and redirects anonymous users to login
2. ✅ lecturer: Uzbek by default, every navigation item works, language persists
3. ✅ lecturer: add a student, duplicate ID is rejected, search finds them
4. ✅ lecturer: create and publish an assignment for LAW-101
5. ✅ student: sees the assignment, uploads a file; cannot open staff pages
6. ✅ lecturer: grades the submission with rubric, approves; student sees the final score
7. ✅ reports export CSV and dark theme / mobile navigation work
8. ✅ settings: the backend check says plainly that demo mode has no real backend
9. ✅ student: mini-test — rules, one question at a time, a violation cancels the attempt, restart, result
10. ✅ lecturer: sees the attempt and the violation log; unlocks a locked student
11. ✅ demo Google sign-in: unknown emails are refused; first sign-in links a fictional student record
12. ✅ command palette: Ctrl+K opens it, arrows and Enter jump to a section, search falls back
13. ✅ student: motivational quotes are shown and a presentation link (Canva) can be handed in without a file
14. ✅ debates: the lecturer posts a motion in class, a student takes a side and argues, then everyone votes
15. ✅ AI assistant: without a server key it says so honestly and gives no fake answers

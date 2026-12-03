# Mini-tests (40 points), anti-cheating and the 3-week plan

Students take short online tests inside the app. The questions, answer keys,
timing and grading stay on the server. The browser only ever receives the
question currently on screen.

## What a lecturer does

1. **Tests → New mini-test.** Choose the subject, groups, opening/closing time,
   the maximum score (40 by default), seconds per question type, the number of
   allowed violations (default 3), and the integrity options (reading lens,
   mandatory fullscreen, show the score right after finishing).
2. **Add questions** one by one, or import a bank with **JSON import**. Question types:
   - `single`: one correct option
   - `multiple`: several correct options (all-or-nothing)
   - `true_false`
   - `case`: a kazus with a scenario text and options, graded automatically
   - `case_open`: a kazus answered in writing and graded by the lecturer
3. **Publish.** Only students of the selected groups see the test, and only
   between the opening and closing times.
4. **Results tab:** each student's state, score out of 40, percentage, grade on
   the 5-point scale (86 / 71 / 56 % thresholds), attempts and violations; CSV
   export. Open each attempt to grade written kazus answers. Written answers
   that are not graded yet are not counted in the score, and the attempt is
   marked "needs grading".
5. **Violations tab:** every recorded event with its time. Nothing is deleted;
   forgiven events stay in the log.
6. **Unlock** a locked student, or **allow a retake**. A retake voids the
   finished attempt but keeps its record.
7. **Release results** to show students their answers per question. Before
   release, a student sees only their score, and only if "show score
   immediately" is on.

### Importing the question bank of the earlier HTML test

The importer accepts the compact format of the earlier standalone HTML test:

```json
{
  "topics": { "7": "Byudjet jarayoni" },
  "questions": [
    { "t": 7, "y": "s",  "q": "Savol", "o": ["A", "B", "C", "D"], "a": [0] },
    { "t": 7, "y": "m",  "q": "Savol", "o": ["A", "B", "C", "D"], "a": [0, 2] },
    { "t": 7, "y": "tf", "q": "Savol", "o": ["Toʻgʻri", "Notoʻgʻri"], "a": [0] },
    { "t": 7, "y": "c",  "c": "Kazus matni", "q": "Savol", "o": ["A", "B"], "a": [1] },
    { "t": 7, "y": "co", "c": "Kazus matni", "q": "Yozma tahlil qiling" }
  ]
}
```

It also accepts this app's own export (**JSON export** on the test page). The
import report lists every skipped question and the reason. Use "Questions per
topic" to give every student a random selection from each topic.

> A bank file contains the answer keys. Never upload it to a public demo, a
> shared chat or a public repository.

## How cheating is prevented

### Enforced on the server (cannot be bypassed from the browser)

- **No answer keys in the browser.** Questions are sent one at a time and
  never include the correct options. Grading happens on the server.
- **Random draw per student:** questions per topic, question order and option
  order are all shuffled.
- **Server-side timing:** each question has its own deadline and the whole
  attempt has a total deadline. An answer that arrives after the deadline
  (plus 3 seconds for network delay) is recorded as unanswered.
- **Forward only:** an answered question cannot be reopened or changed.
- **One tab per attempt:** an attempt is bound to a random token held only by
  the tab that started it. Opening the test in a second tab or window, or
  reloading the page, cancels the running attempt and counts as a violation.
- **Violation → restart → lock:** a violation cancels the attempt. The student
  may start again with a new random draw. After the allowed number of
  violations, the student is locked until the lecturer unlocks them.
- **One completed attempt** per student unless the lecturer allows a retake.
- **Row-level security:** students cannot read the questions, attempts or
  violation tables directly (migration `20261203000005`). The test engine on
  the server uses the service-role key **only after it has authorized the
  student**. The key never reaches the browser.

### Detected in the browser (best effort)

While a question is on screen, the page records the following as violations
(each sent to the server, which cancels the attempt):

- switching to another tab or app, minimising the window, or leaving the window
- leaving fullscreen for more than 5 seconds (where fullscreen is supported)
- the Back button or leaving the page
- opening the test in a second window
- developer-tools shortcuts (F12, Ctrl+Shift+I/J/C, Ctrl+U)
- screenshot keys (PrintScreen, ⌘⇧3/4/5) and printing

In addition, copying, cutting, pasting, the context menu, dragging and text
selection are blocked; written answers cannot be pasted; printing hides the test.

The **reading lens** draws the question text on a canvas instead of page text,
so it cannot be selected or found by extensions. Only a narrow band around the
pointer (or the line the student taps) is sharp, so a screenshot does not
capture the whole question. A moving **watermark** shows the student's name, ID
and the time. Turn the lens off for students who use screen readers.

### Honest limits

- A browser cannot see a phone, paper notes or another person in the room.
  Supervision in the classroom is still needed for high-stakes tests.
- Browser-side detection can be bypassed by a technically skilled student, for
  example with a second device, a virtual machine or a modified browser. The
  server-side rules above still hold in every case.
- iPhones and iPads do not support the fullscreen API for web pages. There the
  test runs without fullscreen, but switching apps or tabs is still detected.
- The system never accuses a student automatically and never lowers a grade
  on its own. Violations and similarity scores are information for the
  lecturer to decide on.

## The "at least one mini-test every 3 weeks" plan

**Tests → 3-week plan:**

1. Enter the semester dates. The semester is split into 21-day windows. If fewer
   than 7 days are left at the end, they are added to the last window.
2. The grid shows every subject–group pair in every window:
   - done: a published or closed test
   - planned: a draft
   - due now: the current window and no test yet
   - missed: a past window without a test
   - upcoming
3. **Create drafts** makes a 40-point draft test for every current and future
   window that has none. Each draft opens in the window's third week at 09:00.
   Add questions, then publish.
4. The dashboard and the Tests page warn when a window is due or was missed.

## Configuration

| Setting | Where | Purpose |
| --- | --- | --- |
| Migration `20261203000005_mini_tests_integrity_google.sql` | Supabase SQL editor / `supabase db push` | Tables, RLS policies, account linking |
| `SUPABASE_SERVICE_ROLE_KEY` | Hosting environment (server only, **no** `NEXT_PUBLIC_` prefix) | Lets the server-side test engine read questions and write attempts after authorizing the student |

In demo mode, mini-tests work without any configuration (fictional data).
**Settings → System status** shows whether the mini-test engine is ready.

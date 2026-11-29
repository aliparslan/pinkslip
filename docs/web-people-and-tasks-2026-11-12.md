# The website: who it is for and what they came to do (2026-11-12)

The owner asked for this before any more layout: think through who uses the
site, what each wants to do, and the shortest path to it. The people, their
order and the answers under each were agreed on Nov 13. The first task's
scope, at the end, is waiting for approval; nothing is built until it has it.

It is not grounded in usage numbers, and won't be for now: the owner chose
not to pull counts (Nov 12), because there are too few users for them to
mean much. The four people below come from the product's own flows and from
reasoning, and get tested by the owner's judgement and by building.

What Pinkslip owns, agreed with the owner on Nov 13, each said as a plain
fact: every job comes from the company's own careers page, checked every
hour; you see an application before it goes, and what was sent after; no
ads, and employers don't pay Pinkslip; and the price.

## Who Pinkslip is for, and who it isn't

**For:** new grads and people early or mid-career, looking mainly at
software-first companies, who want the hunt to take less of their life.

**Not for:** someone who wants two hundred applications sent across any
field while they sleep. Other tools are built for that person.
Saying so keeps the site from growing a feature for every kind of search.

## The four people

Each is defined by why they opened the site today. One person is all four
at different moments.

### 1. Sitting down to apply

Has an account. Comes most days or a few times a week, usually in the
evening, at a laptop. This is the person the desktop exists for.

Came to: get through what is new and send applications.

Shortest path:
1. Open the site. Jobs is there, with what is new since the last visit
   first and counted.
2. Move to the first job with a key. It opens beside the list.
3. Decide with one key: apply for me, save, or hide. The next job opens.
4. When the new ones are done, check each queued application and send.
5. Leave. Sends carry on; a line at the bottom says how far along.

On screen: what makes the decision (pay, place, years asked, visa, the real
date), and one clear main action. Not on screen: a quiz, scores, offers.

Decided (owner, Nov 13):
- What is new since they last looked comes first, the same rule the app
  already uses for Jobs. No saved searches under Jobs; the prototype's
  nested sections were invented and are gone.
- A row says whether Pinkslip can send the job, and a filter shows only
  those. Counted on Nov 12, Pinkslip sends 43% of open jobs (Ashby and
  Greenhouse); the other 57% open the employer's site (Amazon 31%, Workday
  7%, Google 6%, Apple 4%, others 9%), then "did you apply?" on return.

### 2. Keeping the hunt in order

Has ten to forty applications going. Comes when something happens (a reply,
an interview) or for a weekly tidy.

Came to: see what moved, get ready for an interview, change a stage.

Shortest path, when something happened:
1. Open the site. Today lists only what needs them: an interview on
   Thursday, an assessment due, a reply.
2. Click it. The application's page: its timeline, the next step, notes,
   what was sent.
3. Change the stage or the date there.

Shortest path, for the weekly tidy:
1. Tracker, as a table. Sort by when each last moved.
2. Tick the dead ones and archive them together.

Not on screen: charts, goals, streaks.

Decided (owner, Nov 13): a signed-in person lands on Today when something
needs them, and on Jobs otherwise.

### 3. Arriving signed out

Came from a shared job link, a search result, the App Store page, or a
friend. Has a minute.

Came to: judge one job, or judge Pinkslip.

Shortest path, from a job link:
1. The job, readable in full, no account.
2. Apply or Save asks for sign-in at that moment, and returns to the same
   job afterwards.

Shortest path, from the front door:
1. One screen that says what Pinkslip is and how it differs.
2. Real jobs straight away, with no sign-up wall.
3. Sign in when they want to keep something.

This is where the differentiators are said out loud, so the landing page
belongs to this person.

Decided (owner, Nov 13): for a guest, `/` is the landing page and the feed
moves to `/jobs`. What Pinkslip owns is said there as plain facts, once,
with no slogans and no adjectives about Pinkslip itself.

### 4. Setting up

Just signed in, or back to fix something. Has a resume as a PDF.

Came to: get the resume, the standing answers and the preferences right
once, so applying works.

Shortest path:
1. Drop the PDF in. Pinkslip reads it.
2. Correct what it read, with the PDF beside it.
3. Answer the questions every application asks (work authorisation and the
   like).
4. Pick what to look for. Jobs opens.

A computer is the best place for this: a keyboard, files, room for two
columns. The site should make it the easiest part of Pinkslip, since the app
can't.

Decided (owner, Nov 13): no walk-through. A new person lands in Jobs, and
the site asks for the resume and each answer when it is first needed.

## What matters most

| Person | How often | How much it decides whether they stay | Build |
| --- | --- | --- | --- |
| 1. Sitting down to apply | Most days | Most: it is the product | First |
| 3. Arriving signed out | Once each, but everyone | High: it is the first minute | The job page comes with person 1; the landing page can run alongside |
| 2. Keeping the hunt in order | Weekly, and when something happens | High once they have applications | Second |
| 4. Setting up | Once, then rarely | Blocks applying if it goes badly | Third |

## Building it task by task

Each is small enough to review alone, and each builds only what its path
needs. Kit parts, sizes and frame pieces arrive with the task that first
uses them, so nothing is on screen waiting for a later task to fill it.

1. Read and decide on a job (person 1, steps 1 to 3; the job page also
   serves person 3).
2. Apply for me from the computer (person 1, steps 4 and 5).
3. What needs me, and the application page (person 2).
4. The weekly tidy in Tracker (person 2).
5. Setting up (person 4).
6. The landing page (person 3), alongside any of the above.

Phone-size comes after.

## What this already changes in the prototype

- The named sidebar holds Today, Jobs, Tracker and You, with stages under
  Tracker and nothing under Jobs. It arrives when Today and the stages exist
  to fill it (task 3); until then the icon rail stays. See task 1 below.
- The status line is for sends in progress and nothing else.
- Ticking several rows stays only where a path uses it: queueing several
  jobs, archiving several applications.
- No home dashboard.

## Decided on Nov 12

- The website's free plan includes 3 sends a week, the same as the app.
- A browser extension can go on the roadmap, but only one that is better
  than what exists. Until then the site hands off the jobs it can't send
  and says so on the row.
- No usage counts.

The four people, their order and every answer above were agreed by the owner
on Nov 13. What is open now is the first task's scope, below.

## Task 1: read and decide on a job (for approval)

For the person sitting down to apply, steps 1 to 3 of their path. Desktop
widths only; phone-size keeps today's screen. Everything listed is real:
data the site already has, or a rule the app already uses.

### What changes, and why

| | On the site today | After task 1 | Why |
| --- | --- | --- | --- |
| The list | A 400px column; the pane beside it is empty until a row is picked | Takes the full width until a job is picked | No half-empty window; more jobs in view |
| A row | Two lines | One line: company, role, place, pay, age, in columns | Compare down a column |
| Can Pinkslip send it | Not shown | A small mark on the row, using the app's Apply for me icon | Know before opening whether it is one click or the employer's site |
| What comes first | Newest first | A first group, "New since" the last look, with its count; then the app's dated groups | Step 1 of the path |
| Read and unread | Kept per account | Unchanged | It already works |
| Filters | One Filters sheet | The app's own filters and sort as menus in the bar, plus "Pinkslip can send" | One click, and the same choices as the app |
| Opening a job | Fills the pane | Docks on the right; the list keeps company, role and age; Escape closes it | Keeps the place in the list |
| The job | Title, company, date, pay, the posting | Adds years asked and visa when Pinkslip has read them; the main button says what it does ("Open Amazon's site") | The facts that decide; an honest button |
| Keys | J and K step through jobs while one is open | Also from the list with none open, plus the arrows; S saves, H hides, Enter opens the posting, Escape closes | One key per decision |

### Not in task 1

- Apply for me and the sends line (task 2). Until then the main button
  opens the posting, as it does today.
- Ticking several rows (it arrives with queueing several, in task 2).
- Today, the named sidebar, the landing page and the move to `/jobs`.
- Anything at phone size.

### Shown to the owner in four steps

Each is looked at locally before the next starts.

1. Rows and groups at full width, with "new since" and the send mark.
2. The docked job, its facts and its button.
3. Filters in the bar.
4. Keys.

### What comes with step 1 and isn't visible

- Desktop sizes (row, bar, pane) go into `tokens.ts`, not the CSS.
- The row and the bar are built in the kit, each with a `/_kit` demo.
- The three guards from `web-desktop-research-2026-11-11.md`: spacing
  tokens linted, raw controls kept inside the kit, one list of breakpoints.
- Screenshot baselines of Jobs at 1440, light and dark.
- "Pinkslip can send" as a filter needs one new, optional parameter on the
  jobs API, since the list loads in pages.

### Three choices inside it

1. **The named sidebar waits.** This changes "frame first", which was agreed
   earlier. Built now it would hold three links and a lot of empty space,
   the same filler the invented sections were. Recommended: keep the icon
   rail until Today and Tracker's stages exist.
2. **Where "last looked" is remembered.** In this browser, as the app
   remembers it on the phone, or on the account so it follows the person.
   Recommended: this browser, for now.
3. **The send mark.** The app's Apply for me icon with no words, named in a
   tooltip. Recommended.

The owner approved this scope and the three recommendations on Nov 13.

### Step 1 as built (2026-11-13, waiting for the owner's look)

**The look comes from the app's kit, not the website's old one.** The first
version of this step was styled from `src/kit`, the port design. The owner
rejected that: "i really hated the way the old kit looked", and the site is
to go "off of the kit made for the app". So:

- `tokens.css` now carries the app kit's tokens as `--ui-*` (colours in all
  four modes, the type roles, the 4pt grid, radii, sizes), beside the port
  set. Before, they were written for the phone only.
- `apps/webapp/src/ui` is the app's kit for the web. Each part is the
  counterpart of one in `apps/native/src/ui` and reads only `--ui-*`: `Text`,
  `CompanyLogo`, `SectionHeader`, `JobRow`, and the app's own bot mark.
  `src/kit` retires screen by screen as its screens are rebuilt.
- The Jobs list uses them at every width. A narrow list gets the app's own
  two-line row; a wide one puts the same parts on one line.

What the Jobs list does, at 1100px and wider:

- **The row** is title first, as in the app: title, company, place, pay,
  age. Unread is Medium weight for an account and nothing else; there is no
  dot and read rows aren't dimmed. Place and pay read as the app's rows do
  ("New York", "$160–190K").
- **Headings** are the app's section header: the name in the display face
  with its count at the far right.
- **The bot mark** sits in front of the age (owner, 2026-11-29; see
  `web-jobs-row-alignment-2026-11-20.md`), on jobs Pinkslip can send, only
  to accounts that have Apply for me today (the job page's flag).
- **"New since" goes by the posting's date**, the date the list is sorted
  by. A job found since the last look but posted before it stays in its
  dated group. A visit ends after 30 minutes away.
- **Three headings the app doesn't have:** "Earlier today" after a "New
  since" group, "Nothing new since…", and "Highest pay" when sorted
  by pay.
- **The job still opens in today's pane**, docked at 40% of the window. Its
  contents are step 2 and are still in the old look, as are the search box,
  the row's menu and the rail.

**Density is the owner's to pick**, on `/_kit-list`:

| | Row | Type | From the app's kit? |
| --- | --- | --- | --- |
| As the app | Two lines, 64 | Subhead 15 | Yes, the app's Jobs row |
| One line | 44 | Subhead 15 | Yes: `listRow` and Subhead |
| One line, tight | 36 | Footnote 13 | The type is; 36 is not an app size |

The Jobs page uses "One line" until the owner picks.

Derived for the desktop, because the phone has no such state: hover is half
the app's fill, and the job open beside the list takes the app's pressed
fill.

The guards:

- Parts under `src/ui` (and the feed's row) may only read `--ui-*` tokens;
  a port token fails stylelint.
- Elsewhere: spacing must be a token, `0`, `auto`, a percentage or a
  `calc()`; the eight breakpoint widths in use are the list, and a ninth
  fails.
- A raw `<button>`, `<input>`, `<select>` or `<textarea>` outside `src/kit`
  and `src/ui` fails `bun run check`, except in the eight files that had one
  before the rule.

Screenshot baselines of the one-line list at 1440, light and dark, are in
`e2e/lines.pw.ts-snapshots`.

The `/_desk` prototypes stay uncommitted as a reference and are deleted when
task 1 lands. `routeTree.gen.ts` lists their route while the dev server has
seen it, so it stays out of any commit until they are gone.

### Step 2 as built (2026-11-29, waiting for the owner's look)

The job beside the list, drawn from the app's job page in the app kit:

- The logo, company and title (Title 2); the facts as the app's ticket
  (Level and Experience, Location, Pay and Visa sponsorship), with its
  perforated stub ("Posted Sep 10 · via Greenhouse") and the paper grain;
  "Fits your search" when the profile says why; the posting in the app's
  long-text style.
- Save and Apply pinned at the bottom as in the app. The Apply button says
  where it goes, "Apply on OpenAI's site", since it leaves Pinkslip; it is
  gray when the listing is closed or the link is missing, and says "Applied
  Oct 10" or the stage once applied. The "…" menu holds everything else, as
  before.
- The job-fact rules (`ticketRows`, `fitsYourSearch`, `applyButtonState`)
  moved to `packages/core/src/job-facts.ts`; the app re-exports them, so both
  read one copy.
- Not yet: the app's tear when you apply (comes with Apply for me, task 2),
  the Locations sheet behind "and 3 more", and the menu, search box and
  skeleton lines, which are still in the old look.

Also from the owner on Nov 29: the rail shows the app icon's drawing on the
page at 40px, with no tile, and the tab you're on sits in the app's soft
gray oval with its icon filled in ink, instead of pink.

### Steps 3 and 4 as built (2026-11-29): task 1 done

- **Filters:** the app's chips under the search, Level, Role, Location and
  Pay, each a menu that shows its choice once picked; Role and Location
  pick several; Clear at the end. Accounts with Apply for me get "Pinkslip
  can send" (`sends=1` on the jobs API). The sort sits on the first
  heading ("Newest" or "Highest pay"), as in the app. The Filters sheet is
  gone, and with it the website-only "Saved jobs only" and "long-running
  listings" options, which the app never had.
- **Keys:** with no job open, J or the down arrow opens the first. With
  one open: J and K or the arrows move, S saves, H hides and opens the
  next, Enter applies, Escape closes. The row moved to stays in view.
- **The rest of Jobs in the app's look:** the search field, both "…"
  menus, the loading lines, and the stale-feed note.

## Task 2: Apply for me from the computer (approved with all three picks, owner, 2026-11-29)

For the person sitting down to apply, steps 4 and 5 of their path. Built
from the app's send flow (`apps/native/src/features/redesign/sends`); the
data hooks (start, answer, stop, the list of sends) are already shared in
`packages/data`. Only Greenhouse and Ashby forms (43% of open jobs); the
rest keep "Apply on X's site". Testing uses dry runs only.

| | What it does | From the app |
| --- | --- | --- |
| The button | On a job Pinkslip can send, the pink button says "Apply for me". Its caret holds "Check first" (fills everything, stops before Submit) and "Apply myself" | ApplyButton |
| While it runs | The same button turns gray and fills as the form does: "Applying · 4 of 9 filled", then "Sent · waiting for Stripe". The ticket's stub tears off when it goes out | ApplyButton states, the stub tear |
| Questions | A send that stops on questions shows them in the job pane, answered once and remembered, then Send | Waiting sends sheet |
| Several at once | Tick rows in the list (the tick that appears on hover), then "Apply for me to 3" in the bar. One application per company at a time, as in the app | The queue |
| Progress | A line at the foot of the list: "Applying to Stripe · 2 of 3", click to open it | The live bar |
| Proof | "What it sent": the answers and the form's screenshots, from the job once sent | The sent page |
| Limits | Free accounts: 3 sends a week. Said only where it bites ("1 left this week" on the button's caret menu) | Plan limits |
| No resume yet | The first send asks for the resume PDF; if there is none, it opens Resume | Resume upload |

Three choices inside it:

1. **Send straight away, as the app does**, with Check first in the caret.
   Recommended, so both behave the same.
2. **Queueing several is in task 2**, not later. Recommended: it is the
   thing a computer does better than the phone.
3. **The stub tears on the web too**, as a CSS animation, still when
   reduced motion is on. Recommended.

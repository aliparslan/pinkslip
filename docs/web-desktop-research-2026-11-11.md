# Website rebuild: desktop research (2026-11-11)

The iOS app is on the App Store. The website has had 23 commits since
mid-October against the app's 290, and the owner wants it rebuilt for the
computer from the ground up, then for phones. This is the research before any
design. The three layout directions at the end are built to look at:
`/_desk` on the local dev server.

Owner's decisions (Nov 11): desktop first; close to parity with the app; each
medium does what it is best at; design in the browser, not Paper, behind
guards that keep the work on the kit; a landing page is wanted; tailoring stays
hidden but scaffolded; straight to main after local approval.

## Where the site stands

| | Website | iOS app |
| --- | --- | --- |
| Sections | Jobs, Tracker, You | Today, Jobs, Tracker, Search, You |
| Jobs | Search box, one Filters sheet | Chips (Level, Role, Location, Pay), sort, dated groups, swipes |
| Tracker | Saved and Applied lists | Stages (Saved to Offer, three endings), application pages, interview events |
| Applying | Opens the posting | Apply for me, sends, the live bar |
| Companies | A hide list | Company pages |
| People | None | Recruiter email (admins) |
| First visit | The feed | Onboarding over Jobs |

At 1440 wide the site is an icon rail, a 400px list and a job pane that is
empty until a row is picked. Most of the window does nothing, and nothing
answers the keyboard beyond tabbing.

## What the computer is for

The phone is for triage: a new job arrives, you save or hide it. The computer
is where people sit down to apply and to manage the hunt (owner agreed,
Nov 11). So the desktop should be good at three things the phone is not:

1. **Reading many jobs fast.** List and job side by side, next job on a key.
2. **Working the Tracker.** Sort, group, change several at once, see dates.
3. **Preparing material.** Resume and answers with room to edit.

## What the reading says

**Density is value over time and space, not small type**
([Matt Ström-Awn, "UI Density"](https://mattstromawn.com/writing/ui-density/)).
He splits it four ways, and each maps to something here:

- *Visual*: how much is on screen. Grouping changes how dense the same
  amount looks, so dated groups and aligned columns let rows sit tighter.
- *Information*: every mark carries something. This is the owner's "every
  piece of information earns its place".
- *Design*: fewer, more consistent decisions. Same-looking things mean the
  same thing everywhere.
- *Time*: what you can do per minute. Under 100ms feels instant and an
  animation there makes it feel slower; 100ms to 1s is where a transition
  helps. He rates speed above cramming more in: the Bloomberg Terminal's
  strength is that every screen loads at once.

So for Pinkslip: rows near 32px, no animation on selecting a row or moving
with the keyboard, pages loaded before they are asked for (the router already
preloads on hover), and motion kept for things that take time, like a send.

**Linear rebuilt its chrome as an "inverted L"**
([part II of its redesign](https://linear.app/now/how-we-redesigned-the-linear-ui)):
the sidebar and the header are one frame, and the content sits inside it. Its
stated goals were less visual noise, alignment, and denser, clearer
navigation. Its [March 2026 refresh](https://linear.app/changelog/2026-03-12-ui-refresh)
made headers and view controls the same in every view and dimmed the sidebar
so the content stands out. It also notes the chrome must work in a browser,
where back, forward and tabs already exist.

**Zed and the Claude app** (the owner's two references) share a shape: the
work is in the centre, panels dock on the left and right and can be closed,
and a thin bar at the bottom carries status. Type is around 13px, rows are
one line, and almost everything has a key. Zed's three docks only ever hold
panels, which is why it stays orderly as panels are added.

## References seen (Mobbin, web)

- Linear: [grouped one-line list](https://mobbin.com/screens/0ac97560-1aef-4907-a356-8c18c749437b),
  [several selected, one bar of actions](https://mobbin.com/screens/97ac166b-44cc-41ce-9113-43b3491ab809),
  [list or board, grouping, which columns show](https://mobbin.com/screens/815793b1-5c75-43ac-94c7-93380781e337).
- Notion Mail: [views with counts, one-line rows, reading pane with next and previous](https://mobbin.com/screens/6cbf9d6c-b0d2-4d89-9ee5-57bbd6fec0cf).
- Front and Intercom: [three](https://mobbin.com/screens/ca886cf9-1312-40e6-a0bc-e7a20dc8973c)
  and [four](https://mobbin.com/screens/b1a806f1-b212-45a8-b525-fea3fa01b961)
  panes. Four is too many for one person's job hunt.
- Twenty and Lightfield: [a table with a record panel](https://mobbin.com/screens/02d0d302-bdc3-4b3c-bdda-7675ba46819e),
  [the same, quieter](https://mobbin.com/screens/76496176-2e7f-4ccf-a3db-c01a422dcb59).
- Midday: [icon rail, table, panel over the page](https://mobbin.com/screens/ff74afd4-2389-4ff1-b0c5-942519e98e23).


## Three directions

Each is built at `/_desk` with 40 real jobs from the public catalog and made-up
applications. Posting text is a stand-in. They differ in what the window is
organised around.

| | A. Workbench | B. Inbox | C. Ledger |
| --- | --- | --- | --- |
| Closest to | Zed, the Claude app | Notion Mail | Linear, Twenty |
| Navigation | Named sidebar: sections, your filters, Tracker stages with counts | Icon rail, as now | Named sidebar, dimmer |
| Jobs | Two-line list in a middle column | One-line rows the full width, in dated groups | A table with column headings you can sort |
| A job opens | In a pane that is always there | In a reading pane that slides over the right half | In a panel over the table |
| Tracker | The same three panes; stages in the sidebar | The same rows, grouped by stage | A table grouped by stage, tick several, one bar of actions |
| Sends in progress | Status bar along the bottom | A line above the list | Status bar along the bottom |
| Best at | Reading one job after another | Clearing new jobs quickly | Managing many applications |
| Weakest at | Comparing jobs; the list column is narrow | Showing where you are; little chrome | Reading; a table makes jobs feel like records |

They can be mixed. A likely blend is A's frame (sidebar, status bar, panes
that close) with B's rows for Jobs and C's table for Tracker.

### The blend (owner, Nov 12: "in agreement", asked to see it)

Built as the fourth direction, `/_desk?v=4`:

- **Frame, from Workbench.** The named sidebar with your views and Tracker's
  stages, and the status bar. Both side panels close: `[` or the bar's
  button hides the sidebar (its views and stages come up as chips in the
  bar), and Escape closes the job.
- **Jobs, from Inbox.** One-line rows in dated groups that fold. With no job
  open the rows run the full width with place and pay; opening one docks the
  job on the right and the rows keep company, role and age.
- **Tracker, from Ledger.** The table grouped by stage, headings that sort
  (Company, Role, Moved), Next and Applied stepping aside while a job is open.
- **New in the blend.** A tick appears in a gutter when a row is hovered, in
  Jobs as well as Tracker, and ticking swaps the bar for bulk actions. Ledger
  had this as a permanent column; here it stays out of sight until wanted.
- **Changed from Workbench.** The job pane is no longer always open, so the
  list gets the whole width until a job is picked. Search moved from the
  sidebar to the bar, so it survives the sidebar closing.

### Looking at them

`http://localhost:3002/_desk` while the dev server runs (development only;
the route 404s in a build). The pill at the bottom switches direction, as do
`1` to `4` and the left and right arrows. The view, filters and open job
carry across, so the same job can be compared in each.

Live in all three: Jobs and Tracker, the filters, search, the rows, the job
pane with next and previous, and `J`/`K` or the arrows to move (`Esc` closes
the pane in B and C). In C the column headings sort, groups fold, and ticking
rows swaps the bar for bulk actions. Not live: Today, You, and the buttons
inside the job pane.

The code is `apps/webapp/src/features/desk` and `routes/[_]desk.tsx`,
imported by nothing else, and is deleted once a direction is picked. Rows,
the compact search box and the sizes are written by hand there on purpose:
they are the desktop parts and tokens the kit is missing, and the picked
direction's get built in the kit first.

## Guards

Already enforced by `bun run check`:

- Base UI only inside `src/kit`; `className` only from CSS Modules; inline
  styles only set custom properties; no Tailwind
  (`scripts/check-webapp-governance.ts`).
- Colours, font sizes and radii only from tokens; weights 400, 500, 600; no
  `!important`, no IDs, nesting to 2 (`.stylelintrc.json`).
- `/_kit` screenshot baselines and axe in three themes (`e2e/kit.pw.ts`).

Gaps found, with the guard proposed for each:

| Gap | Guard |
| --- | --- |
| Spacing tokens aren't linted (nothing breaks the rule today, but nothing stops it) | Add `padding`, `margin`, `gap` and `inset` to the stylelint allowed list |
| 8 different breakpoint widths across the CSS | Three named widths in tokens; the governance check rejects any other `min-width` |
| 12 raw `<button>`, `<input>` and `<select>` in screens | Governance check rejects raw controls outside `src/kit` |
| No desktop sizes in the kit (rows, panes, sidebar, status bar) | Add them to `tokens.ts` once a direction is picked; nothing desktop is sized by hand |
| Desktop parts don't exist in the kit | Build Pane, Sidebar, Row, Table, StatusBar and the command menu in the kit first, each on `/_kit`, before any screen uses one |
| Only `/_kit` has screenshot baselines | One baseline per screen at 1440 and 390, light and dark |
| Nothing judges the result as a design | The `design-critic` agent on browser screenshots before each screen is shown to the owner |

## Still to research, in their own rounds

- **Landing page.** Where it lives (`/` for guests, with the feed at `/jobs`,
  is the usual answer), what it says ("sell the calm after", no feature
  lists), and how it hands off to the App Store and to the web app.
- **Phone-size web**, after desktop: the app's five tabs, an App Store banner
  on iPhones.
- **Keyboard map and command menu**, once the layout is picked.
- **Tailoring scaffold**: routes and data shape in place, still hidden.

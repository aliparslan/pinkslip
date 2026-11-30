# Matter's quality-of-life list, against Pinkslip (Nov 29)

Source: Matter's "52 quality-of-life improvements" (Nov 2026,
https://www.getmatter.com/quality-of-life/), a month of polish on their iPhone
app. Numbers below are theirs. Nothing here is built. Every motion or visual
change still goes through Paper and the owner first, and lands behind a Kit
switch.

What Pinkslip has today was read from the code on main at `b9f6ce7`. It hasn't
been checked on a phone for this note.

## Worth bringing over, in order

| # | Matter | Pinkslip today | How it would fit | Size |
| --- | --- | --- | --- | --- |
| 19 | Lists fade under the tab bar with a slight blur | The top already does this: `TopEdgeBlur` (ui/Floating.tsx) blurs and fades the list behind the clock. Rows run straight under the floating tab bar with a hard edge. | Mirror `TopEdgeBlur` at the bottom, behind the tab bar, on Jobs, Tracker, Today and Search. Same mask, same fade, so top and bottom match. | Small |
| 25, 35 | Images fade in instead of popping; small images no longer blow up blurry | Company logos use React Native's `Image` with no fade (ui/CompanyLogo.tsx), so they pop in. Some logos are still small favicons scaled up. | Fade a logo in over about 150ms, only when it actually had to load, so cached logos still appear at once. Separately, list the logos under 64px and replace the worst. | Small |
| 11 | Swipe sideways to the next or previous item | Nothing. A job page closes back to the list and you open the next one. | Swipe left or right on a job page to step through the list it came from. This is the biggest win: going through new jobs is the core loop. It has three catches: the left-edge swipe is iOS's back gesture, the zoom has to land on whichever row you end on, and the list must keep its place. Needs a Paper round. | Large |
| 32 | Numbers roll up instead of changing | Counts change in one frame: section counts (including "25+" becoming the real count), Tracker's stage counts when a job moves, Today's numbers, steps on the live bar. | One small rolling-number part in the kit, used wherever a count changes while you're looking. Digits are already tabular, so nothing shifts. | Small |
| 52, 13, 38 | New loading spinners; a spinner that could spin forever; clearer offline messages | 21 spinners (`ActivityIndicator`) and 11 screens with row placeholders. | A sweep: placeholders wherever the shape is known, one spinner style for the rest, and a time limit that turns a stuck spinner into a plain error line (`isOffline` and `LoadMoreFailed` already exist for the wording). | Medium |
| 1, 4, 9, 21 | Articles open faster, the app launches faster, tab switches are instant | Unmeasured right now. Tab-switch lag came up before and was fixed once. | Measure on a phone: open a job, cold launch, switch tabs. Fix whichever is worst. The numbers come first, then the work. | Medium |
| 27 | Search bar stays under the title; tapping the Search tab again focuses it | Not checked whether tapping the tab again does anything. | Tapping Search again focuses the field, and tapping Jobs or Tracker again scrolls to the top. `useTabBarScroll` already has a `scrollToTop`. | Small |
| 12, 42 | Lists fade in when they refresh; sorting crossfades | Since Nov 9 a filter or sort change cuts over at once and dims only for a wait past 250ms. | Possibly a short fade-in of the new rows. The Nov 9 dim-and-return flashed in dark mode, so this needs the same test: every filter on, dark mode, Clear. It belongs with the chip row revisit in docs/todo-2026-11-08.md. | Small, risky |

## Already there, so only check on a phone

- **2, 18 New items roll in.** Kit "New postings arrive" is on by default: the
  rows make room and uncover the new ones. Tracker moves rows in place
  ("A row changes stage"). Today wasn't checked.
- **17, 33 Long swipe and its exit.** Rebuilt Nov 8, Mail-style, carrying the
  finger's speed. Applied slides out of the feed. Only worth a look for hitches.
- **47 Toasts.** The glass toast has its own entrance (320ms) and exit. Leave it
  unless it looks wrong on the phone.
- **26 Link peek.** The long-press preview exists (JobPreview).

## Not worth it

- **7, 8, 16 A display style per list.** Pinkslip has one row with a compact
  form. A per-list choice is a setting most people never touch, and the app
  keeps rules in Settings, not daily screens.
- **36 A custom pull-to-refresh.** The system spinner is native. A branded one
  is a signature moment that can easily turn into a gimmick, and new rows
  rolling in already show the result of a pull.
- **Reading-app items.** Fonts, the Notebook, Gmail and Notion syncing,
  newsletter cleanup, pull to shuffle, and the weekly reading chart (3, 5, 6,
  14, 15, 20, 22–24, 28, 30, 31, 34, 44, 45, 48, 50) have no Pinkslip
  equivalent.
- **40, 41 "More like this" at the bottom of an article.** For a job that would
  be similar jobs at the bottom of a job page. That's a feature rather than
  polish, so it's a separate decision.

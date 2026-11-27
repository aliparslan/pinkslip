# The tab bar vanishing (2026-11-27)

The owner's reports, on TestFlight 1.4.1:

1. Opening something from a notification, or otherwise, the tab bar sometimes
   disappears and stays gone until the app is force quit.
2. Coming back from some pages, the bar takes a split second to appear.

No fix yet. The bar has had about a dozen patches since October, and the owner's
rule is to stop stacking them and start from what the platform does, so this
needs a reproduction first.

## How the bar hides

`apps/native/src/ui/TabBar.tsx`:

- **Asides.** A page asks the bar to step aside (`useTabBarStepsAside`). Every
  caller ties the ask to `useIsFocused()` (event page, sent page, Search), so an
  ask can't outlive its page being in front. Ruled out by reading.
- **Following.** A page that hides the bar (`TabBarFollowsTransition`: job,
  application, event and send pages) reads, once, the native transition of the
  list under it. The bar then moves with that list's slide (`followStyles`, all
  on the native driver). With nothing to follow, the bar on such a page is
  `null`, and it reappears only when the pathname changes after the page has
  gone.
- **At rest.** With no follower, the bar is drawn from `restingList()` and its
  values are sent to the native side again (the Nov 7 fix for a bar left off to
  the side).

## How an alert opens a page

`apps/native/src/features/shell/AppProviders.tsx`, `open`: navigate to the home
tab, then push the page after `TAB_MOUNT_MS` at launch or a 0 ms timer
otherwise.

## Leads

- **Late bar (report 2).** If the tab hasn't drawn its list yet (a tab not
  opened since launch, with the page pushed on the next tick), the list's
  transition isn't registered when the page reads it (`below` is null). The page
  then has nothing to follow. Back from it, the bar waits for the pathname to
  change at the end of the back animation, which reads as a split second late.
  The same holds for a page above another hiding page, by design.
- **Bar gone for good (report 1).** Not found by reading. Candidates: the tab
  switch and the page push racing (the page landing in a stack other than the
  selected tab's, so the bar follows the wrong tab), or a follower whose list
  was reset leaving native-driven values off screen.

## Reproduction plan

A debug build on a simulator from a clean worktree (Metro on 8082; peers share
the 17 Pro on 8081). Send alerts with `xcrun simctl push` carrying a job URL:

- with the app on Today, the Jobs tab never opened;
- with the app on Jobs, a job page already open;
- from a cold launch.

Each time, go back by button and by swipe, then switch tabs. Record each case,
note when the bar is missing, and read `followers`, `hidingPages` and `asides`
at that moment.

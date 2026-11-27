# The tab bar vanishing (2026-11-27)

The owner's reports, on TestFlight 1.4.1:

1. Opening something from a notification, or otherwise, the tab bar sometimes
   disappears and stays gone until the app is force quit.
2. Coming back from some pages, the bar takes a split second to appear.

Both were reproduced in the simulator and fixed. A third fault turned up on the
way: after an alert opens the app, the bar could light Jobs with its oval still
under Today.

## How the bar hides

`apps/native/src/ui/TabBar.tsx`:

- **Asides.** A page asks the bar to step aside (`useTabBarStepsAside`), tied
  to `useIsFocused()`.
- **Following.** A page that hides the bar (`TabBarFollowsTransition`: job,
  application, event, send and person pages, and You pages with their own bar)
  reads, once, the native transition of the list under it. The bar moves with
  that list's slide. Pages opened above a hiding page keep the bar hidden, by
  design.
- **At rest.** With no follower, the bar is drawn from `restingList()`.

## 1. Gone until a force quit

**Cause.** React Navigation 7's `navigate` pushes a screen instead of going back
to one already in the stack. `router.navigate("/")` (Browse jobs on Today and
Tracker, Go to Jobs on job and event pages) and the alert's
`router.navigate(tab)` pushed a second Jobs list on top of any job page left
open in Jobs. That list sat above a hiding page, so the job page under it kept
the bar hidden there. Taps where the bar should be went to the rows beneath, so
no other tab could be reached. A swipe back was the only way out short of a
force quit.

Reproduced both ways, with the logged stacks:

- an alert with a job page open in Jobs gave `index, jobs/[jobId], index,
  jobs/[jobId]`;
- Browse jobs on Today with a job page left open in Jobs gave a Jobs list with
  no bar.

**Fix.** `goToTab(name)` in `TabBar.tsx` closes the tab's pages first (a
`POP_TO_TOP` aimed at that tab's stack), then switches to it. When the tab isn't
in front, nothing slides for the bar to follow, so it lets go of that tab's
pages at once (`letGoOfTab`). The alert and every "Browse jobs" and "Go to Jobs"
button use it. Before the bar is up (an alert as the app starts), it falls back
to `router.navigate`.

## 2. Late back from some pages

**Cause.** The outreach person page (`people/[threadId]`) was the one page that
hid the bar by stepping aside only, with no follower. On a swipe back it stays
focused until the swipe ends, so the bar popped in about a quarter of a second
after the page had gone.

**Fix.** The route renders `TabBarFollowsTransition`, and `people` joins
`HIDES_BAR`, so the bar slides back with Today's list like every other page.

Measured with no late bar (frame timings from `simctl io recordVideo`): back by
button, edge swipe and swipe down from a job page opened from its row, the same
for a page an alert opened (warm and cold launch), and You's Help page. In each
the bar was back within about 90 ms.

## 3. Oval left on Today

**Cause.** At launch `OpenOnToday` marks Today to be placed without a glide
(`openTabInPlace`). If an alert opens the app just after that first look, the
move to Today never comes, and the mark was a plain variable. Clearing it didn't
redraw the bar, and the oval's position only updates when the selected tab
changes. The bar lit Jobs with the oval under Today until you changed tabs.

**Fix.** The mark is a store the bar subscribes to, `OpenOnToday` cancels it
(`cancelTabInPlace`) when an alert is there, and the oval settles when the mark
clears. A plain launch still opens on Today with no slide (checked frame by
frame).

## Seen, not changed

- An alert's page never finds its row to zoom from: expo-router warns "No
  source view found for identifier jobs-…" and opens it with the plain
  transition. The bar follows it either way.
- "Search everything" on Jobs uses `router.navigate` into Search the same way
  and stacks a second Search screen over a page opened from Search. The bar is
  unaffected (Search hides it itself). Worth `goToTab` plus params if it comes
  up.

## Testing rig

The simulator can't show pushes for this build (it never had notification
permission), so alerts were driven through the app's own handler:

- A detached worktree of main, with Metro on its own port (`native-metro-tabbar`
  in the local launch config), against the iPhone 17 Pro dev client.
- Temporary hooks in that copy only: `globalThis.__openAlert(url)` calls the
  alert-tap code with a fake response, `globalThis.__router` exposes the router,
  and the tab bar logs its followers, asides and stacks.
- The copy's `launchNotificationUrl()` faked a cold launch from an alert.
- JavaScript runs through Metro's inspector proxy (`Runtime.evaluate`), which
  needs `Origin: http://127.0.0.1:<port>`.
- Fake alerts carried only a link, no job IDs, so nothing was recorded against
  the account. Nothing was saved.

Only a phone build can confirm the fixes; they ride the next OTA or build.

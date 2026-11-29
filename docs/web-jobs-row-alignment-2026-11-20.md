# The Jobs row: alignment and where the bot mark goes (2026-11-20)

The owner, looking at step 1 of the desktop Jobs list on `/_kit-list`: "im
not a big fan of the alignment and where the bot icon is going". This is the
research behind a fix: what is off today, measured, and how similar lists on
Mobbin place a small per-row marker. Nothing here is built yet.

## What is off today, measured

On `/_kit-list`, "One line", at 1440 wide (the list is 688 wide, 412 to 1100):

| | Left → right edge |
| --- | --- |
| Heading name ("New since…") | 428 → 572 |
| Heading count | 1078 → 1084 |
| Logo | 428 → 456 |
| Title | 468 → 788 |
| Company | 800 → 972 |
| Bot mark, when there is one | 984 → 1000 |
| Age | 1012 → 1052 |

Three problems:

1. **The count and the age miss each other by 32.** The row keeps 32 at its
   end for the "…" menu, which only shows on hover; the heading doesn't. So
   the right edge of every row is 32 short of the heading's.
2. **The bot mark sits in a hole mid-row.** It has its own column between
   the company and the age, so on rows Pinkslip can't send there's a 16-wide
   gap, and on rows it can, the mark floats in the middle with nothing to
   belong to.
3. **The columns are shares of the width, not sizes.** Title is 1.3 parts and
   company 0.7, so the company's left edge moves with the window and lands
   wherever the share puts it, not on anything in the heading above.

The heading name starting on the logo's edge (428) rather than the title's
(468) is the app's own rule (`List.tsx`: both sit on the 16 margin), so it
stays.

## How similar lists place a per-row marker (Mobbin, web)

The connector reaches Mobbin's search and the account's own saved
collections; the account has none saved. Mobbin's community collections
need a signed-in session on mobbin.com, which the browser pane doesn't have.

Four places, from what turned up:

**1. A leading status column, before the title.** Every row has the slot, so
an empty one reads as "nothing to say".
[Linear](https://mobbin.com/screens/0ac97560-1aef-4907-a356-8c18c749437b)
(status circle before each issue),
[Devin](https://mobbin.com/screens/d9b4c994-f5d0-44cf-b80c-a9c753e52e24) and
[Graphite](https://mobbin.com/screens/3e2205a5-5840-410b-abb3-38ea45add32a)
(pull-request state before the title). It works when every row has a state.
Ours is a yes-or-nothing, so most rows would show an empty slot next to the
logo.

**2. Beside the date, at the row's end.** The marker joins the trailing
cluster, which is ragged anyway.
[Superhuman](https://mobbin.com/screens/e0c1b181-0384-4e82-b424-397a5b7a10f2)
and [Notion Mail](https://mobbin.com/screens/fcbc3ac5-67b3-4732-bb12-999172202799)
keep attachment and status marks by the time, and Superhuman swaps the time
for the row's actions on hover. Pinkslip's own app does this already: the
"needs you" dot sits after the age (`apps/native/src/ui/JobRow.tsx`).

**3. In the facts, as words with an icon.** Several job boards write a
"quick apply" tag among a job's facts. Clear to someone new, but it is text
on every row that has it, which the owner's "label exceptions only" rule
argues against.

**4. As the action itself.** Save and Apply buttons on every row at the
right. Fast, but loud, and it makes the list a form.

Column alignment in the same set: the denser lists
([SuperHi](https://mobbin.com/screens/f6f480c1-bc41-46db-b0ab-8e23dd60e3b0),
[Resend](https://mobbin.com/screens/d9cec26a-74b4-4202-893a-e47a8cf4150e),
[Greptile](https://mobbin.com/screens/e9e774e9-1917-4660-82cf-39f12e038b9e))
give each column a fixed width except one that stretches, and line the
right-most value up with the header's right edge.

## Recommendation

- **The bot mark goes beside the age, in front of it:** "🤖 2h". Same place in
  the two-line row (top right, as the app's dot) and the one-line row (the
  right edge). Rows without it simply start their age there; no hole mid-row.
- **On hover the menu takes the age's place** instead of keeping 32 empty at
  every row's end. The age and the heading's count then share one right edge.
- **Fixed columns, the title stretches:** company 160, place 168, pay 96,
  then the trailing cluster. The title's left edge, the company's and the
  others line up down the list at any window width.
- **Order stays the app's:** title, company, place, pay, then the trailing
  cluster.

The alternative worth seeing beside it is placement 1, a leading column,
if the bot should read as the row's most important fact rather than a
footnote.

## Built (2026-11-20, for the owner to compare)

On `/_kit-list`, with a row look other than "Old", a second switch, "Bot
mark", flips between **Beside the age** and **Before the title**. Both take
the alignment fixes:

- Fixed columns: company 160, place 168, pay 96; the title stretches.
- The age and the bot mark are one cluster at the row's end; the age is as
  wide as "11mo", so the marks stand in one column.
- With a mouse, the "…" menu takes the age's place on hover. Touch keeps the
  menu in view and the room for it.

Measured at 1440 on the real Jobs page: every age ends at 1423, the count's
edge; every place starts at 1071; every pay ends at 1347. On the demo, every
bot mark starts at the same x. `e2e/lines.pw.ts` checks the edges, the hover
swap and the leading placement.

## Decided (owner, 2026-11-29)

**Beside the age.** The "Before the title" option and its switch are gone
from the code. Why it lost: only about 43% of jobs can be sent, so most rows
would have had an empty slot where the eye lands first, and the mark would
have crowded the logo. Anyone who only wants sendable jobs gets the "Pinkslip
can send" filter (step 3) instead of scanning a column.

**One line, 44.** The owner also picked the one-line row (2026-11-29). The
tighter 36 option is gone; "As the app" stays on the demo for comparison,
and narrow windows still get the app's two-line row.

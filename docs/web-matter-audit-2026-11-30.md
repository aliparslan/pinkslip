# Matter for Web, measured (2026-11-30)

The owner wants the website to copy Matter's web app as closely as it can,
then add Pinkslip's own touches where they earn it. This is Matter measured
in the browser at 1440×900, dark theme, signed in, with computed styles and
its own CSS variables (it ships them on `:root`). Every number below is
read from the page, not estimated from screenshots.

## The frame

| Part | Matter | Pinkslip now |
| --- | --- | --- |
| Rail | 60 wide, its own darker shade (`--color-nav-bg` #131314 on #19191b) | ~68 wide, same colour as the page, hairline at its edge |
| Rail mark | 22×22, centred in the top 48 | 28, in a 44 slot |
| Rail buttons | 40×36, radius 8; icons 18; rest `text-2`, current on `--color-selected` (white 8.6%) in `text`; hover changes colour only, no fill | 36×36, radius 8, icons 20; hover adds a fill |
| Rail groups | a 24×1 rule in `--color-line`, 6 above and below | a hairline under Search only |
| List pane | 380 wide; the rail and list together are one 440 "sidebar" | 360–420 |
| Pane divider | 1px `--color-line` #262628 that is also a resize handle | 0.5px separator, fixed |
| Toolbars | 48 high, no rule under them | 44, with a hairline |
| Toolbar buttons | 30×30, radius 7, Lucide icons 16 at stroke 2, `text-2`; hover changes colour only; 2 apart | 32 square, radius 8, Phosphor 18 regular, hover fill |
| List title | "Queue", 15 semibold, sits in a 26-high pill (padding 4 8, radius 7) so it can open a menu | "Jobs", Section role (18 Medium) |
| Reading column | 640 (`--reading-column`), 780 wide setting | 680 |

## The list row

| | Matter | Pinkslip now |
| --- | --- | --- |
| Height | 44 (`--list-row-height`), one line | ~64, two lines |
| Inset | 12 from the pane edge, radius 8, padding 0 14, gap 14 | 8 inset, radius 8 |
| Icon | 20×20, radius 5, a 5% white backing | 40 logo |
| Title | 15/20, weight 500, `text` | Subhead 15, 400 (500 when unread) |
| Long titles | `nowrap`, clipped, mask `linear-gradient(90deg, #000 calc(100% − 54px), transparent calc(100% − 14px))` | same idea, 32 fade |
| Hover | no fill; the row's actions appear at its end (two 28×28 buttons on the page colour, radius 0 8 8 0) | half fill; the menu replaces the age |
| Selected | `--color-selected` (white 8.6%); stepping by keys uses `--color-selected-keys` (white 12%) | `--ui-fill` |
| Rules between rows | none | none |

## Menus

- Sheet: 244 wide, radius 10, padding 7 5, background the raised colour
  (page + 6% white in dark), shadow `0 0 0 .5px #ffffff14, 0 8px 28px #00000080`.
- Items: 32 high, radius 6, padding 0 9, gap 9, **13.5 regular**.
  Icon 16 in `text-2`, the label in `text`, the key in **12 `text-3`** at
  the end (`F`, `N`, `⇧A`, `⌘C`, `⌘⌫`). Danger in #ff6b6b with its icon.
- Groups split by a rule: 13 between groups (1px with 6 each side).
- Motion: in 150ms, out 100ms (`--duration-menu-in/out`).
- Groups in the article menu: act on it (Favorite, Tags, Note) / where it
  goes (top or bottom of Queue) / side panels / Appearance / the author /
  copy and export / report and delete.

## Tooltips

- 26 high, padding 5 8, radius 6, **12/16 weight 500**.
- Dark: #2c2c2e with #f2f2f4 text and a 0.5px white ring plus
  `0 4px 14px #00000073`. Light: #1c1c1e with white text, no shadow.
- The key follows the name in the same 12, at 62% opacity: "Search /".
- Opens to the side of rail items, below toolbar buttons.

## Type and space

Matter's UI is the system font at desktop sizes, not phone sizes:

| Token | Size | Used for |
| --- | --- | --- |
| `--text-2xs` / `xs` / `sm` | 11 / 11.5 / 12 | keys, tooltips |
| `--text-ui-sm` | 12.5 | |
| `--text-meta` | 13 | meta lines |
| `--text-byline` | 13.5 | menus, the byline |
| `--text-base` | 14 | body of the UI |
| `--text-lg` | 15 | row titles, the list title |
| `--text-xl` / `2xl` | 16 / 20 | |
| `--text-title` / `title-small` | 30 / 25 | article titles |
| `--text-reading` | 17.5 | reading text (19 in serif) |

- Weights 500 and 600 in the UI; leading 1.2 / 1.3 / 1.5, reading 1.68.
- Space steps of 2: 1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24, 26, 30, 32, 44.
- Radii: 2, 4, 6, 7 (controls), 8 (rows), 10 (cards, menus), 14 (panels).

Pinkslip's website uses the app's iPhone sizes (Body 17, Subhead 15,
Footnote 13; rows of 44 to 84). That is what reads as "the scale is off":
everything is about a step larger than a desktop app.

## Colour (dark, then light)

| Role | Dark | Light |
| --- | --- | --- |
| Page | #19191b | #fff |
| Rail | #131314 | #f7f7f5 |
| Line | #262628 | #f3f3f0 |
| Text | #ececee | #1c1c1e |
| Text 2 | #9d9da3 | #6c6c71 |
| Text 3 | #6a6a70 | #a0a0a5 |
| Hover | white 5% | black 4% |
| Selected | white 8.6% | black 6.7% |
| Selected by keys | white 12% | black 9.4% |
| Accent | #5b8cff | #2f6bff |
| Danger | #ff6b6b | #d93f3f |

Pinkslip's neutrals (the app's `--ui-*`) are close to these already. The
accent stays Pinkslip's pink.

## Motion

Hover and press 150ms, press scale 0.96, menus 150 in / 100 out, toasts
220 / 150, fades 100ms with `cubic-bezier(.2, 0, 0, 1)`, enter
`cubic-bezier(.32, .72, 0, 1)`.

## Search

The rail's Search opens its own page (`/search`): the list pane's toolbar
becomes the field ("Search your library"), with a two-way switch under it
(Queue only / Full library) and a quiet hint ("Search titles, sources and
authors"). The article stays open beside it. Pinkslip's search mode
already works this way, without the switch.

## The small things (second pass, 2026-11-30)

Read from Matter's own CSS rules, not from screenshots.

### Rows, exactly

- `margin: 0 12px 1px`. **The 1px under every row is why a selected row
  and the hovered one under it never touch**: two fills, a hairline of
  page between them. Rows have no rules; that gap is the only separation.
- `padding: 0 14px; gap: 14px; min-height: 44px; border-radius: 8px;
  user-select: none; cursor: default` (rows are not link-pointers).
- Hover: `background: var(--color-hover)` (white 5% / black 4%), easing in
  over 150ms `ease-out`. No hover at all on touch (`@media (hover: none)`).
- Selected: `--color-selected` (white 8.6% / black 6.7%), **no transition**,
  so a click lands at once while hover still eases.
- Stepping with the keyboard puts `kbd-nav` on the page: hover is
  ignored, the row actions stay hidden, and the selected row takes the
  brighter `--color-selected-keys` (white 12% / black 9.4%). Moving the
  mouse again ends it.
- A row whose menu is open keeps the hover tint.
- The title fades rather than ending in an ellipsis:
  `mask-image: linear-gradient(90deg, #000 calc(100% - 54px), transparent calc(100% - 14px))`.
- Row actions sit over the row's end on a `--row-tint` (hover, selected
  or picked, layered on the page colour) with a 28px fade on their left,
  so they cover the title cleanly. They fade in over 120ms. With a
  trailing count or tag, that trail slides left 73px over 120ms instead.
- Picked for bulk actions: an accent tint (`accent 14%`, hover 18%, picked
  and selected 25%), and a 15px box with a 1.5px edge and radius 4 in a
  30px target.
- A newly saved item: its title fades from `text-3` to `text` over 220ms;
  the rail's new entries flash `--color-selected` for the first 35% of
  the animation (`fresh`).

### Buttons

- Toolbar icon buttons: 30×30, radius 7, `text-2`. Hover: `--color-hover`
  fill and `text`. Pressed: scale 0.96 over 150ms.
- Rail buttons: 40×36, radius 8. Hover changes only the colour (to
  `text-2`); the current one keeps its fill.
- Text buttons (`.btn`): 30 high, padding 0 12, radius 8, 13.5 medium.
  Variants: plain (hover fill), tinted (selected fill), ink (filled with
  the text colour, hover at 88%), outline, dim, danger. Disabled at 45%.
  An open menu's button keeps its hover fill.
- Segmented switch: a `--color-hover` track with 2 padding and radius 8;
  options 26 high, 13 medium, `text-2`; the chosen one on the page colour
  (dark: `--color-solid-hover`) with a 0.5px edge and a 1px shadow.

### Menus, palette, tooltips, toasts

- Menus come in with `menu-pop`: opacity 0 and scale 0.96 to 1, 150ms;
  out 100ms. Submenus 90ms.
- Tooltips come in with `tip-in` (opacity and scale 0.97). Neighbours
  open instantly once one is showing (`.instant`). Keys in a tooltip are
  little caps: 16 high, 11 medium, inset 1px ring at 24%, radius 4; plain
  ones ("/") drop the cap.
- ⌘K palette: 672 wide, radius 14, rows 52 with 28 inset and 14 gap at 15,
  the highlighted row on a soft band (white 7.5%); in 200ms with
  `cubic-bezier(.32,.72,0,1)` from scale 0.97; closing scales to 0.98.
  It opens on a breadcrumb chip of where you are ("Inbox"), then "Type a
  command or search…". Key sequences show as caps ("G Q").
- Toasts: bottom 24, centred, the tooltip's dark chip, radius 10, padding
  9 10 9 16, gap 14, weight 500. The action is semibold at 80% opacity,
  100% on hover. Leaving: opacity 0 and 6px down. In 220ms, out 150ms.

### Pages

- **Queue:** the two panes as measured above.
- **Inbox, empty:** the empty note sits on a `45fr auto 55fr` grid, so it
  rests a little above the middle. A 46 tile with a 40 inner card and an
  18 icon (tile shadow, lifts 1px on hover), then the title 15 semibold,
  then 14 `text-2`, max 34em, fading in 4px up over 220ms. The reader
  side shows a faint wall of characters fading in over 0.9s instead of
  "Select an article".
- **Discover:** a three-column card grid; while loading, grey skeleton
  cards that pulse (`sk-pulse`, opacity to 0.55).
- **Search:** its own page; the field in the list toolbar, a segmented
  switch under it, the article left open.
- **Library (rail, on hover):** a menu beside the icon: Recents,
  Favorites, Highlights, Archive / Articles, Newsletters, PDFs.
- **Following, Tags (rail, on hover):** a card beside the rail with its
  own title and a +, and an empty note inside when there's nothing.
- **Settings:** the list pane becomes the settings list (rows 32, radius
  8, `text-2`, 14), the page a 640 column with a 24/32 semibold title and
  grouped cards (radius 10, the raised colour, a 0.5px edge), each row 13
  16 padding with its label left and value or action right, and a red
  text action for deleting the account.

### Keys

Single keys work when no field has focus; ⌘ keys always work.

| Do | Key |
| --- | --- |
| Command palette | ⌘K |
| Go to Queue, Inbox, Discover | G then Q, I, D |
| Search | / |
| Settings | ⌘, |
| Next or previous | J K |
| Move through the list after clicking | ↑ ↓ |
| Between the list and the article | ← → |
| Focus mode | ↩ |
| Sidebar | ⌘B |
| Open original | O |
| Archive, Save, Favorite, Tags | E, S, F, T |
| Move up or down the Queue | ⌥↑ ↓ |
| Delete | ⌘⌫ |
| Undo | Z |
| Pick one | X |
| Pick as you move | ⇧↑ ↓ |
| Pick a range | ⇧ click |
| Pick all | ⌘A |
| Act on the picked | ⌘K |
| Clear the picked | Esc |
| Copy link | ⌘C |

For Pinkslip: J K, S save, H not interested (Matter's E), O open the
posting, X pick, ⇧↑↓, ⌘A, ⌘K, Z undo, G then J/T/Y for Jobs, Tracker,
You, ⌘, for settings.

## What to copy, in order

1. **A desktop scale for the website.** New web-only tokens beside `ui*`
   in `packages/tokens/src/tokens.ts` (say `uiDesk`), taken from Matter's
   table above: UI text 14, row titles 15/500, menus 13.5, meta 13, keys
   and tooltips 12, titles 25–30. The app's tokens stay as they are.
2. **The frame:** rail 60 on its own darker shade with 40×36 buttons and
   18 icons; toolbars 48 with no rule; list pane 380 with a 1px divider
   that drags to resize; reading column 640.
3. **Rows at 44:** a 20 logo, one line of title at 15/500, and the
   company, place, pay and age as one 13 meta line beside or under it.
   This is the one real Pinkslip question: Matter's rows carry a title
   only, and a job needs its company and pay to be scanned. Options for
   the owner: (a) title and company on one line, pay at the end; (b) keep
   two lines at Matter's sizes (about 52 high).
4. **Hover adds no fill;** the row's actions appear at its end instead.
   Selected rows on Matter's two greys (clicked vs stepped by keys).
5. **Icons:** Lucide's look is 16 at stroke 2 in toolbars. Pinkslip uses
   Phosphor (owner, Oct: Lucide is overused). Phosphor Regular at 16 is
   close; the owner can decide whether to switch packs.
6. **Menus and tooltips at Matter's sizes** (13.5 items, 12 keys, 12/500
   tooltips on the dark chip).
7. **Search's switch:** "Matching your search / All jobs" under the
   field, the same two-way choice.

Then flair, once it reads like Matter: the paper ticket, the tear, the
send bar, the bot mark, the pink.

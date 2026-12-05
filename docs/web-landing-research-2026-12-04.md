# Landing page research: Rex's build, and paper-look products · Dec 4, 2026

The owner asked for this after the four step panels (01 to 04) read as
slapped together: muddy colours, no common thread, labels too small, boxes
within boxes on a phone, and a texture that looked like smudges. Two parts:
how Rex's page is actually built (read from its live CSS), and how products
with a paper or stationery feel get it without looking cheesy.

## Rex (superlogical.com/rex), from its live styles

The source isn't public: github.com/superlogical has no public repositories,
and none of Mitchell Hashimoto's pinned repositories is the site. The page is
SvelteKit (`/_app/immutable/…`, `svelte-*` classes, CSS built by Lightning
CSS). The values below were read from the computed styles and stylesheets
in the browser.

| Thing | Rex's value | What it does |
| --- | --- | --- |
| Surfaces | Page white or `--color-paper: #f5f5f4`; panes `color-mix(in srgb, ink 1.5–4%, paper)`; dark panes `#070708` and `#191b17` | Two surfaces only, light grey and near-black. Colour lives inside the product pictures, never in the panes |
| Ink | `#181d16` (a faint green-black), muted `#737b6f` | One ink, one grey; the grey is tinted to match |
| Panes | `--pane-radius: 14px`, `--pane-gap: 6px`, inset `65px` on desktop and `1.5rem` on a phone, height `calc(100svh − 12px)` | Every pane is the same shape, nearly a screen tall, edge to edge with 6px between: a rhythm, not a collection of cards |
| Phone | The same 6px gap at the screen's edge; no page gutter; the product bleeds off the pane | No boxes within boxes: the pane is the only frame |
| Type | Suisse Intl, weight 400 everywhere; h1 about 36px at −0.035em; headings the same size as body (17 to 24px, fluid: `min(calc(.3 * 1.2vw + 1rem), 1.54rem)`), ink line then grey line; smallest text a 15px caption | Hierarchy from colour and position, not weight or tiny labels |
| Texture | None on the page. A `NoiseGradient` component puts pixelated grain (`mix-blend-mode: overlay`, `image-rendering: pixelated`) over the hero's gradient wallpaper only | Grain belongs to an image, not to the paper the page is printed on |
| Motion | `--stagger-dur: .6s`, `--stagger-distance: 12px`, `--stagger-blur: 3px`, `cubic-bezier(.22, 1, .36, 1)` | A soft rise with a little blur, once |
| Breakpoints | 30rem, 56rem, 80rem, 120rem | Two-up rows from 56rem |

## Paper and stationery products

Read: Daylight, reMarkable, Things, Craft, mymind, Are.na, Linear's Method
(teenage.engineering showed only an advent calendar). The fetches returned
text, not CSS, so this is about structure and approach.

1. **The product is the paper, not the background** (Daylight, reMarkable).
   Neither textures the page; the paper is the thing they show.
2. **Artifacts with believable contents** (Craft, Things). Small replicas of
   real screens with real-looking entries read as paper because of what's
   written on them.
3. **Numbering like a printed document** (Are.na's 1 to 5 "How it works",
   Linear's 2.1, 3.6). Structure that reads as a form or ledger, at the
   text's own size.
4. **One typeface, one voice** (Are.na is set entirely in one face). The
   printed feel comes from consistency, not decoration.
5. **Calm, short copy** (mymind's "Remember everything. Organize nothing.").
6. **Paper as a choice, not a costume** (Craft offers "Paper" as one theme of
   about eighteen).

## What it means for Pinkslip's landing

- No texture on the page. The cotton grain stays where the app uses it, on
  the ticket.
- Two surfaces, as Rex: the page, and panes of the page colour with a little
  ink in it, plus one dark. Pink appears inside the product (the slip, the
  stage marks, Apply) rather than as a panel colour, so it keeps meaning
  "Pinkslip did this".
- Every step pane the same shape and rhythm, edge to edge on a phone with no
  frame inside a frame.
- Steps named at the headline's size as a two-tone sentence ("Find. Every
  job links back to the company's own posting."), not a 13px "01 Find".
- Show the real product in each pane (the list, the Tracker, the sent record,
  the reminders), not decoration.

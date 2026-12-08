# Pinkslip tokens

The single source of truth is `src/tokens.ts`. `bun run generate` emits:

- `src/tokens.css`: the web stylesheet. It declares the
  `@layer reset, tokens, base, kit, app` order and every `--ui-*` value in
  each mode. `src/fonts.css` holds the `@font-face` declarations.
- `src/native.ts`: the same values for iOS, with OKLCH converted to hex or
  rgba and sizes as point numbers. `light`, `contrast` and `lightContrast`
  override `dark`, as the stylesheet cascades.
- `src/types.ts`: prop-value unions shared by the web and native kits, so an
  off-scale value is a type error on both platforms.

`bun run check` fails when the generated files drift or when a font misses a
required glyph.

The Klim WOFF2s are still the cut-down trials: they carry ~67 characters and
almost no punctuation. `scripts/glyphs.ts` records their exact coverage, so a
font whose sha256 changes switches automatically to full-coverage mode and must
contain every character in `REQUIRED_PUNCTUATION`. Run
`bun scripts/check-glyphs.ts --strict` against the bought files before launch.

There is one palette (`uiDark` and the modes that override it), read by both
kits. Colours must sit inside sRGB. Never edit a generated file by hand.

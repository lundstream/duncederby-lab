# Graphic profile (lab edition)

Copied from the Dunce Derby landing page (`duncederby-landing/docs/graphic-profile.md` and
`src/profile/`) and adapted for the lab. The lab uses one palette, **Chalkboard**, and one font,
**Jersey 10**. The rules below are the landing page's rules; what is specific to the lab is marked.
Where this document and the code disagree, the code's tests decide and this document gets fixed.

## 1. Pixels

- One virtual pixel is the smallest thing that exists. Every sprite position and size is a whole
  number of virtual pixels.
- Scale up by whole numbers only, with nearest-neighbor sampling. No smoothing, no fractional
  scale, no CSS `transform: scale()` on art. The scale is counted in device pixels, so one virtual
  pixel is always an exact square of physical pixels, also at device pixel ratios such as 1.5 or
  2.625 (`pixelCanvas` in `src/client/kit/pixels.ts`).
- Art is never shown smaller than 1 CSS pixel per virtual pixel.
- No antialiasing anywhere in the art. Canvases use `image-rendering: pixelated`.

## 2. Color

### Rules

- The palette has exactly 16 colors. Everything that is drawn uses them only: CSS, canvas,
  sprites. The only other values allowed are `transparent` and `currentColor`.
- Code never contains a hex value outside `src/profile/palettes.ts`. It names a **role**
  (`outline`, `paper`) or an **alias** (`on-primary`). CSS uses `var(--c-<role>)` or
  `var(--c-<alias>)`. A unit test scans the source for color literals.
- Contrast: all text pairings meet WCAG AA (4.5:1); the focus ring and button boundaries 3:1.
- Distinctness: every pair of colors is at least 0.06 apart in OKLab.
- Nothing fades: alpha blending would create colors outside the palette.
- These rules are unit tests (`src/profile/palettes.test.ts`).

### Chalkboard

Dark classroom greens and slate, chalk white, soft chalk colors, cream paper and one strong red.
The role names come from the game (where `cake` is sponge and `paper` is the cap's paper); in the
lab they are simply the 16 colors and are used for whatever they suit.

| Role | Hex | Use in the lab |
|------|-----|----------------|
| `bg` | `#1b3227` | Page background |
| `surface` | `#2a4a3a` | Panels and cards |
| `outline` | `#0b1511` | Outlines, borders, hard shadows |
| `ink` | `#f3f1e7` | Main text, chalk white |
| `muted` | `#a8c4b3` | Secondary text |
| `primary` | `#f6d55c` | Main action, yellow chalk |
| `secondary` | `#8ec4ec` | Second action, blue chalk |
| `accent` | `#c9a6f2` | Highlights, lilac chalk |
| `success` | `#8edb8c` | YES, good results |
| `danger` | `#cc2a20` | NO, the one strong red |
| `cake` | `#d89a52` | Warm orange-brown |
| `cake-shade` | `#7e4625` | Dark brown |
| `frosting` | `#f8bcd5` | Pink |
| `plate` | `#d0dadb` | Pale slate |
| `paper` | `#eedcae` | Cream paper, the cards |
| `paper-shade` | `#b39c6a` | Paper in shadow |

### Aliases

| Alias | Role |
|-------|------|
| `text` | `ink` |
| `text-muted` | `muted` |
| `border` | `outline` |
| `stage` | `surface` |
| `focus` | `primary` |
| `on-primary`, `on-secondary`, `on-accent`, `on-success` | `outline` |
| `on-danger` | `ink` |

## 3. Typography

- Jersey 10 only (OFL-1.1, self-hosted from `@fontsource/jersey-10`, latin, weight 400),
  `font-synthesis: none`.
- Rendered only at whole multiples of its native size, 56/3 px (18.667 px). Line heights are whole
  numbers of font pixels, so baselines land on the grid.
- Body text is never below 1x (18.667 px).

| Step | Narrow / wide (from 720 px) | Line height (font px) |
|------|-----------------------------|-----------------------|
| small | 1x / 1x | 24 |
| body | 1x / 1x | 25 |
| lead | 1x / 2x | 24 |
| h3 | 1x / 2x | 20 |
| h2 | 2x / 3x | 20 |
| h1 | 2x / 3x | 19 |
| display | 3x / 4x | 19 |

Implementation: `src/profile/fonts.ts`, CSS custom properties `--fs-<step>` and `--lh-<step>`
from `src/profile/tokens.ts`.

## 4. UI primitives

- The UI pixel unit `--u` is 2 CSS px. Borders, shadows, padding and gaps are multiples of it.
- Pixel borders have notched corners (four offset box-shadows, corners left empty). Shadows are
  hard, offset by whole units, in `outline`. No rounded corners, no blur, no gradients.
- Primitives (`src/profile/css/ui.css`): button (primary, secondary, accent, quiet, yes, no; hover,
  pressed, focus, disabled), panel, **card** (lab: a panel that is one tappable thing, used for the
  home screen's actions), badge, and **stamp** (lab: YES in `success`, NO in `danger`, landing in
  two whole-number frames).
- Focus is always visible: a 2-unit ring in the `focus` alias.

## 5. Motion

- Things appear, disappear or move; they never fade.
- Scaling effects use whole factors in discrete frames (the stamp lands at 2x, then 1x).
- `prefers-reduced-motion: reduce` skips animations and shows the end state after the same short
  hold. There is no sound.

## 6. Art

- All artwork is original pixel art. No emotes, memes, mascots, logos, existing game characters or
  other copyrighted material.
- **Lab rule: never draw a dunce cap.** The cap belongs to a loser in the real game and is never
  decoration.
- Conventions: a 1 px `outline` around shapes, flat fills, light from the top left (shaded side on
  the right), no isolated single pixels of detail and no 1 px gaps.

## 7. Sprites

A sprite is a grid of palette roles, never of hex values (`src/profile/grid.ts`). In code it is
written as rows of characters with a legend:

| Char | Role | Char | Role |
|------|------|------|------|
| `.` | transparent | `#` | `outline` |
| `y` | `primary` | `b` | `secondary` |
| `a` | `accent` | `g` | `success` |
| `r` | `danger` | `m` | `muted` |
| `c` | `cake` | `C` | `cake-shade` |
| `f` | `frosting` | `l` | `plate` |
| `p` | `paper` | `P` | `paper-shade` |
| `i` | `ink` | `s` / `k` | `surface` / `bg` |

Lab difference: the landing page avoids `ink`, `surface` and `bg` in sprites because they change
between palettes. The lab has one palette, so they may be used; the finished Judge uses `ink`.

### Finished sprites as PNG

Finished sprites live in `assets/sprites/<id>.png` (lower case letters, digits and dashes). At
build time each one is converted into a palette-role grid (`virtual:profile/sprites`). Every
opaque pixel must be exactly one of the 16 Chalkboard colors and every other pixel fully
transparent; otherwise the build stops with an error that names the file, the color and the first
place it was found, for example:

`assets/sprites/judge.png: colors outside the Chalkboard palette: #ff00ff (1 px, first at 3,5).`

| Sprite | Size | Use |
|--------|------|-----|
| `judge` | 31 x 47 | The Judge: bald, moustache, heavy eyelids, never impressed. Drawn at 2x or more. |

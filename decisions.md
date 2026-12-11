# Decisions

Every decision the brief did not settle, with a one-line reason. Grouped by area; newest items are
added to their area.

## Foundation

- **Same toolchain as the landing page: TypeScript 7, Vite 8, Vitest 5, Node 22.** The graphic
  profile code is copied from there and keeps working unchanged.
- **Lint with Biome, not ESLint.** typescript-eslint supports TypeScript below 6.1 only; Biome
  needs no TypeScript API, is one dependency and runs in a second. Formatting is not enforced.
- **The server runs its TypeScript directly with Node's type stripping
  (`--experimental-strip-types`), no server build step.** One source of truth, nothing to keep in
  sync; `erasableSyntaxOnly` in tsconfig makes the type checker refuse syntax Node cannot strip
  (enums, parameter properties, namespaces).
- **The shell lives in `src/`, experiments in `experiments/` at the top level.** The boundary is a
  folder boundary that a test can check (no experiment name in `src/`, no import between
  experiments).
- **`docs/reference/` is ignored by Git, like in the landing repository, and the Judge PNG is
  copied to `assets/sprites/judge.png`.** The brief keeps the folder out of the site and the image;
  the build needs the sprite inside the Docker build context, so the finished sprite gets a
  committed home of its own.
- **`npm run dev` runs two processes (Fastify with `--watch`, Vite with a proxy for `/api`).** No
  extra dependency, and production serves the same API from the same code.
- **Runtime data goes to `data/` locally (git-ignored) and to a named volume in Docker.**
- **Biome allows duplicate CSS properties and `!important`.** The copied base stylesheet uses both
  on purpose (`100vh` then `100svh` as a fallback; the reduced-motion and visually-hidden rules).

## Graphic profile

- **Copied, not imported: `palettes.ts`, `color.ts`, `fonts.ts`, `tokens.ts`, `grid.ts`, the CSS
  and the CDP driver, trimmed to Chalkboard and Jersey 10.** The brief names only these; palette
  and font switching, the boot script and the other two palettes would be dead code here.
- **The 16 role names stay the game's names (`cake`, `paper`, ...).** Art and code stay
  interchangeable with the game; the docs say what each color is used for in the lab.
- **The Judge PNG is checked against Chalkboard directly, not against Party Paper as the landing
  page's replacement PNGs are.** The finished Judge is drawn in Chalkboard, and the brief asks for
  exactly that check. Every PNG in `assets/sprites/` goes through it, so a later sprite is checked
  the same way.
- **`ink` is allowed in sprites.** The landing page avoids it because it flips between palettes;
  the lab has one palette, and the finished Judge uses it for his shirt.
- **New primitives: a card (a panel that is one tappable thing), quiet/yes/no buttons and YES/NO
  stamps; the score display is dropped.** The home screen needs cards, the Judge needs stamps,
  and nothing in the lab has a score.
- **The palette rule for code is a unit test that scans `src/` and `experiments/` for color
  literals.** There is one palette and no PNG overrides at runtime, so the landing page's
  per-palette browser checks are not needed; sprite PNGs are checked by the build.
- **Pixel canvases are scaled in whole device pixels (`deviceScale`).** At a device pixel ratio
  of 2.625 a "2x" sprite becomes 5 device pixels per virtual pixel, slightly under 2 CSS px but
  exact; this is the landing page's rule.

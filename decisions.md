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

## Shell basics

- **The server creates the anonymous id** (128 random bits, hex) on the first visit; the browser
  keeps it in `localStorage` and sends it as the `X-Lab-Player` header. No cookie is needed and
  the server never trusts a malformed id. A well-formed id the server has not seen (after the data
  was reset, say) is registered as a first visit.
- **The id, the admin token and the day override travel as request headers** (`X-Lab-Player`,
  `X-Lab-Admin`, `X-Lab-Day`), never in stored URLs or logs.
- **Everything done under the admin day override goes to a separate test partition
  (`data/test/`).** Verification (three simulated players, the deployed practice puzzle) then never
  mixes with real players, and the test partition still behaves like the real thing, tallies
  included. The statistics page can show either.
- **Attempts are stored as append-only snapshots (`attempts.jsonl`, last line wins on replay);
  statistics are computed from `events.jsonl` alone.** Both files stay plain JSONL; the log is
  the record the statistics and the fixture tests are about.
- **Rate limits: 120 requests in a burst and 2 per second per id; new ids 60 in a burst and 1
  per second for the whole server.** A puzzle takes about 15 requests, so a person never meets the
  limit; a script cannot flood the log. Nothing about the sender is kept, the buckets are in memory.
- **Free text is clipped to 300 characters after collapsing white space; event data to plain JSON
  of at most 4000 bytes.**
- **Fastify's own logging is off.** Its request log would write addresses and user agents to the
  container log; the server prints only its start line and error messages without request data.
- **`LAB_ADMIN_TOKEN` must be at least 16 characters, and config errors never echo it.**
- **Without `LAB_START_DATE` the test starts today**, which makes `npm start` useful at once.
- **A test day starts at midnight in `LAB_TIMEZONE` and is counted in calendar days**, so a
  daylight-saving day of 23 or 25 hours is still one day (tested).
- **Security headers on every response:** a same-origin Content-Security-Policy, `nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, a restrictive `Permissions-Policy`;
  `no-store` for the API, a year for hashed assets, `no-cache` for pages.

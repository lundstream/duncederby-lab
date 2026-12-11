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
- **The favicon is the Judge's head, cut from the finished sprite at build time** (24 x 24 at 2x).
- **Security headers on every response:** a same-origin Content-Security-Policy, `nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, a restrictive `Permissions-Policy`;
  `no-store` for the API, a year for hashed assets, `no-cache` for pages.

## The Judge's Rule

- **Opening "Today's Judge puzzle" creates the day's attempt.** No extra start button: the start
  cards are the introduction. The shell's "started" therefore means "opened on that day".
- **The practice is part of the first attempt and cannot be skipped.** It is short, and a skip
  button would split players into two groups. A player who leaves during the practice gets it
  again on their next puzzle; once finished it never comes back.
- **The practice has the same steps as a real puzzle, the theory field included, but no reason
  question and no share line.** It teaches the whole flow; it does not count. Its events carry
  `practice: true`.
- **The server rules on every card and keeps the rule, the final cards and their verdicts until
  their moment.** The browser receives the final cards only after the theory step, and the
  verdicts and the rule only after the reason question (changed before the first player, see the
  last section). Puzzle data lives in a `*.server.ts` file.
- **Times are measured on the server** (time since the previous action, time per puzzle from
  the moment the puzzle was shown to the predictions).
- **The attempt is finished when the predictions are locked.** (First "judged"; the moment is the
  same, the reveal now waits for the reason question.)
- The first result screen ("Solved" or "Not solved", "Called it after N cards", "The Judge is not
  impressed." in every case) and the share lines "called it after" / "wrong call after" were
  replaced before the first player; see the last section.
- **The rules panel ("The secret rule") is open by default and can be closed.** Shortened so the
  Judge, both piles and the first row of cards fit the first screen at 360 x 800.
- **Card art: 22 x 30 cream cards, a 14 x 14 shape, one to three 4 x 4 dots.** Drawn from the
  card data, so art and rules cannot disagree; cards to ask about at 3x, piles at 2x. The colours
  of the shapes changed before the first player (see the last section).
- **The verdicts are revealed one every 1.1 s, each as a stamp beside the Judge**; with reduced
  motion they appear together after a short hold. Only the Judge's stamp "lands" (2x, then 1x).
- **If the test day changes in the middle of a puzzle, the next action is refused (409) and the
  player goes back to the start.** The day's attempt is what counts; this edge is rare at midnight.
- **For now the experiment registers its own two routes (`/api/judge-rule/open`, `/act`)**;
  item 8 replaces them with the shell's generic routes.

## Think Like Everyone Else

- **The pictures are drawn in code with a small pixel pen (rectangles, ellipses, polygons, lines)
  on a 22 x 22 body, then get an automatic one-pixel outline: 24 x 24 each.** One consistent
  style for 27 pictures, easy to adjust; reviewed on a contact sheet (`scripts/picture-sheet.ts`).
- **Day 1: pencil, mug, lamp, calculator, scissors, clock, plant, book, glasses. Day 2: kettle,
  pan, spoon, fork, bowl, toaster, whisk, jar, mitt. Day 3: cat, dog, fish, bird, mouse, turtle,
  snail, rabbit, owl.** A stapler was drawn first and replaced: at 24 pixels it read as a brick.
  Plausible favourites: mug, pencil and plant; kettle, toaster and pan; cat, dog and owl. Animals
  are plain side or front views (no frog, which is too close to a known meme; the bird is a robin
  in browns, not a blue logo-like bird).
- **Pick, then confirm ("Vote for Mug").** "Final once confirmed" needs a confirmation step; the
  page says the vote is final before it is cast.
- **Opening "Today's vote" creates the attempt, so "started" means "saw the grid" and "finished"
  means "voted".** That difference is worth counting.
- **After voting the page shows the player's own pick and "The tally opens tomorrow."** Nothing
  about other players; a test checks the response carries no counts.
- **The tally lists the nine pictures sorted by votes, with bars, "Top" (or "Shared top" for a
  tie) and "Your pick".** The sentence is "You thought like everyone else." or "You did not think
  like everyone else."; a player who did not vote gets "You did not vote that day." and a day with
  no votes "Nobody voted that day."
- **The tally shown is always that of the day before today, capped at the last test day.** After
  the test the last day's tally stays visible.
- **For now the experiment registers its own routes**; item 8 replaces them with the shell's.

## Home screen

- **Today's actions come first, in the player's order of experiments; results of yesterday follow
  in a separate group.** They are a different kind of thing (looking back, not playing).
- **The order of experiments is the ids sorted, rotated by the id: with two experiments, by the
  parity of the id's last hex digit.** Derived from the id, it can never change for a player, and
  every visit event records the order shown, so order effects can be checked in the log.
- **States in words on a badge: "Not started", "In progress", "Done"; "Not voted", "Voted";
  "Not opened", "Opened".** A vote attempt that was opened but not voted still says "Not voted".
- **"Opens soon." before day 1; "The test is over, thank you." after the last day, with "The last
  tally" (the last test day's tally) still there.** No dates and no "day 2 of 3": nothing counts
  down.
- **One neutral line about what the actions are ("Each one can be played once a day.") and one
  about privacy at the bottom ("An anonymous test. The lab keeps a random id for this browser and
  what you do here. No names, no accounts.").** Honest, and no nudge.
- **Routes in the browser are hashes (`#/play/<id>`, `#/results/<id>`).** The day override stays
  in the query string while the player moves around, and the server needs no page fallbacks.

## Statistics

- **Everything is computed from the log (`events.jsonl`) of one partition, on request.** The log
  is small; one source of truth, and fixture logs test exactly what the page shows.
- **A player "visited" a test day if the log has any event of theirs on that day.** A page left
  open overnight still counts on the day it was used.
- **"Returning" on day N means seen on an earlier test day.** Visits before day 1 do not make a
  player returning; players seen only before or after the test are counted in one line.
- **The order of opening is the sequence of distinct actions in the order each was first opened
  that day ("Tally, then Vote"), counted per sequence; "Nothing" counts returning players who
  opened no action.**
- **The per-player table shows the first 8 characters of the id, which experiment was listed
  first for them, and per day what they started, finished or opened.**
- **The report is made of two kinds of blocks only, text and tables.** The page renders any
  experiment's section without knowing anything about it, and a section that throws is replaced
  by an error line instead of breaking the page.
- **The statistics page is its own entry (`/stats/`), so players never download its code. The
  token is typed into a password field or given as `?admin=`, and kept in memory only.** It is
  sent as a header; the raw log is downloaded through the same header (fetch, then a blob link).
- **The page can switch between real players and the test partition (day override).**
- **The Judge's section counts the practice separately, lists every called puzzle (skipped and
  unfinished theories included) with the cards in words ("plain triangle 2: YES"), and adds
  "Called without asking" and "Players who started a puzzle on two or more days".** Those two
  numbers are the stop criterion.
- **Tally openings are counted from the shell's server-side "opened" events, not from the
  screen's own "tally-opened" event.** Both are logged; the server's cannot be lost to a closed
  tab.

## The experiment contract (item 8)

What the two experiments had in common after items 4 to 7, and therefore moved into the shell:
the open, act and results routes (identical apart from names), the attempt handling around them,
the "opened" logging, the client wiring (load the screens, open, act, mount), the home screen
entries, the statistics entries and the list of client events. Each experiment now has one
entry point, `index.ts`, and no routes of its own.

- **The shell finds experiments itself: the server reads `experiments/*/index.ts` at start, the
  browser build uses `import.meta.glob`.** Nothing in `src/` lists them. Folders starting with
  `_` or `.` are skipped.
- **One entry point declares everything, and server-only parts are `*.server.ts` files imported
  by their default export; the browser build replaces those files with `null`.** This keeps one
  readable declaration per experiment without shipping rules or answers to the browser. A test
  builds the client and checks that no `*.server.ts` module is in it.
- **Screens are loaded lazily (`screens: () => import('./screens.ts')`).** The server can import
  the entry point without touching DOM code or CSS, and players download a game's code only when
  they open it.
- **Server logic is four functions plus `results` for next-day experiments: `start`, `action`
  (returns the new state and whether the attempt is finished), `finish` (the result), `view`.**
  The shell stores the state, so the logic stays pure and testable.
- **The shell gives server logic the player's earlier attempts (`ctx.previous`).** That is all the
  practice round needed; the shell knows nothing about practice.
- **Content per day is a record keyed by day, checked at start against `LAB_DAYS`.** A missing
  day stops the server with a message instead of failing for a player.
- **Events are declared with who logs them and what they mean.** The server refuses undeclared
  client events; undeclared server events are written with a warning (a mistake in logging must
  not break a game). The statistics page lists each experiment's events.
- **`PlayerError` is how logic refuses an action (HTTP 400 with the message).**
- **The share box became part of the play context (`ctx.shareBox(line)`), and client logging
  `ctx.log(...)`.** Screens no longer need to know their own id.
- **`src/server/testing.ts` (`testLab`) lets an experiment test itself through the real shell.**
  The scaffolded experiment's tests use it.
- **`src/boundary.test.ts` reads every experiment's id, title and labels from its entry point and
  fails if any shell file contains one, if an experiment imports outside its folder and `src/`,
  or if the shell imports an experiment file directly.** The test itself names no experiment.
  Shell tests use fake experiments (`src/server/fixtures/fake.ts`).
- **`npm run new-experiment <id>` writes a minimal "pick one of two" experiment from
  `scripts/experiment-template/` (with `--next-day`, a results page too).** Small enough to read
  in a few minutes, and it uses every part of the contract.
- **The scaffold test (`npm run test:scaffold`) copies the repository to a temporary folder,
  links `node_modules`, scaffolds one immediate and one next-day experiment, checks that no other
  file changed, builds, runs the whole unit suite there, starts the server and checks the home
  screen and the statistics through the API and in headless Edge.** It is separate from
  `npm test` because it needs a browser and takes about a minute; the Docker build runs
  `npm test` only.

### Not generalised, and why

- **Practice rounds, reveals, piles, stamps beside the Judge.** They belong to one game. The
  shell offers what they needed (earlier attempts, the state, CSS stamps), not the features.
- **One attempt per player per experiment per day, no rounds.** Several steps in a day live in
  the one attempt's state, as the practice does. A second kind of attempt would complicate every
  statistic for one experiment.
- **Two verdict timings only, immediate and next day.** "After three days" or "when everyone has
  voted" has no experiment yet.
- **Results are only ever the previous day's (the last day's after the test).** No archive of
  older days: the test is about what players do today, and a browsable history is a product
  feature.
- **The share line's text.** The shell copies and logs it; only the experiment can know what
  would give its answer away, so each experiment tests its own lines.
- **Statistics are blocks of text and tables, computed by each experiment from its events.** No
  generic charts, no generic "rate" or "funnel" model: the two sections share almost nothing
  beyond small helpers (`median`, `share`, `formatMs`), which are in `src/shared/stats.ts`.
- **Event data is free JSON within size limits, no schema per event.** Declared names and
  descriptions were enough to keep the log readable.
- **Home labels and states are fixed words per experiment.** No dynamic state text ("2 cards
  asked"): a richer home screen would start to nudge.
- **The order of experiments on the home screen is a rotation of all of them by the id.** No
  weights, no pinning, no per-experiment schedule.
- **Content must exist for every test day.** No experiments that run on some days only, no
  per-player variants or A/B splits.
- **The picture pen and the card art stay in their experiments.** Each has one user; the shell
  has the grid functions they are built on.
- **The tally logic (winners, ties) stays in the vote experiment**, not a shell "poll" helper.
- **The browser verification script plays the two real experiments by name.** It is verification
  tooling outside the shell; new experiments are covered by the scaffold test instead.

## Docker and verification

- **One image: Node 22 on Alpine runs the server's TypeScript directly; the build stage runs
  `npm test` and `npm run build`.** A failing test never produces an image, so a Git push that
  breaks a test leaves the running stack as it was.
- **The runtime image has production dependencies only, no test files, runs as the `node` user
  and keeps data in `/data` (the named volume `lab-data`).**
- **A healthcheck on `/healthz` with busybox `wget`**, as on the landing page.
- **`LAB_START_DATE` defaults to empty in Compose, which means "today" in the server.** A stack
  that forgets the variable starts the test at once instead of failing; the stack for this test
  sets it.
- **The browser pass runs against the Docker container, through the day override, so it uses the
  production build and never touches real players' data.** Tally counts are checked against the
  test partition's earlier votes (read from the statistics API first), so the pass can be
  repeated on the same server.
- **Three players in three browser profiles; one with normal motion (the reveal animation), two
  with reduced motion (fast, and covers the reduced-motion path).**
- **The Judge is drawn at 3x from 720 px wide.** At 2x he looked small next to the cards on a
  desktop screen.

## Deployment

- **Deployed as a Git-based Portainer stack, `duncederby-lab`, from `main` with polling every
  5 minutes and `pull_policy: build`.** Same pattern as the landing page, which already works on
  the same server.
- **The host port was chosen at deploy time as the first port from 8091 that no container
  publishes, no stack variable names, and nothing on the host answers.** It is a stack variable
  on the server and is not recorded in the repository.
- **The admin token was generated locally (24 random bytes, base64url) and sent only to the
  Portainer API as a stack variable.** It was never printed, logged or written to a file.
- **`LAB_START_DATE` was set to the day after deployment; `LAB_DAYS` 3 and `LAB_TIMEZONE`
  Europe/Stockholm are set explicitly in the stack.**
- **The Portainer API was driven from a script in a temporary folder that reads
  `PORTAINER_URL` and `PORTAINER_TOKEN` from the environment.** Nothing about the server is in
  the repository, the commits or these documents.
- **The deployed site was checked through the day override (test partition)**, plus one normal
  visit per screen size to see "Opens soon."; those two visits are in the real log as players
  seen before day 1, which the statistics count separately.

## The Judge's Rule, changes before the first player

A second brief changed the Judge's Rule before the first real player. Everything below is inside
the experiment; the shell did not change.

- **The puzzle data is the brief's, checked by a test that compares it field by field.** Day 2
  keeps its cards in a new final order, day 3 has new sets, so the three days no longer share the
  final verdicts NO, YES, NO. A test checks that no two scored days share a sequence.
- **Consistent rules and the shortest proof are computed in `analysis.server.ts`, by brute
  force.** 28 rules and at most 7 investigation cards (128 subsets) make this instant, and a
  computed answer cannot drift from the data.
- **Striped shapes are yellow (`primary`) with 2-pixel dark stripes (`outline`), plain shapes solid
  blue (`secondary`).** The stripes start and end with a yellow band inside the outline, so the
  bottom of a striped square does not read as a thick border. Either colour or stripes alone tell
  the two apart; the rules panel still says "striped" and "plain".
- **"Three cards are held back for the final verdicts." also shows when no cards are left to ask
  about**, under "No cards left to ask about.": that is when a player is most likely to wonder.
- **A scored run has a fifth phase, `reason`, between `predict` and `done`.** The server withholds
  everything derived from the answers (verdicts, count, rule, rules still fitting, the Judge's
  line, the share line, the useful card) until the reason is answered or skipped, so nothing can
  leak through the network either, and a reload at the question shows the question again.
- **The attempt is still finished when the predictions are locked, before the reason question.**
  The outcome is fixed then; a player who closes the tab at the question still counts as
  finished, and the home screen says "Done".
- **The predict button says "Lock my answers" in a scored puzzle and "Show the verdicts" in the
  practice.** In a scored puzzle the verdicts do not come next, so the old label would mislead.
- **The reason screen says "Your answers are locked." above the question; "See result" is a quiet
  button under the three answers.** Answers are logged as `reason`, skips as `reason-skipped`,
  both with the number of rules still fitting.
- **The result keeps the three final cards with "You said ..." beside the Judge's stamp and a
  Right/Wrong badge, under the headline**, and the reveal animation still runs, now after the
  reason step. The count headline is the size of a section heading.
- **All result wording is built in one browser-safe module (`text.ts`) from the server's view.**
  The screen shows exactly those lines and the tests read them, so the brief's sentences are tested
  as players see them. The theory is shown as text, never as HTML.
- **"You called after N cards." and the rules still fitting share one paragraph.** They are one
  thought: how much evidence there was at the call.
- **The useful card's sentence names the first rival (in the order of the rule list: single
  conditions first) among those the chosen card rules out.** The simplest rival is the easiest to
  recognise. Pressing the button again shows the same card and logs nothing.
- **The useful card appears after the share line.** It is extra, on request; the brief's result
  order ends with the share line.
- **The practice result has no theory echo, no "You called after", no Judge's line and no extra
  sentence before "Play today's puzzle".** The brief lists what it shows "and nothing more"; the
  badge at the top already says the practice does not count.
- **`first-puzzle-started` is logged with `puzzle-started` when no earlier attempt of the player
  has a scored puzzle**, so it is right also for a player who finished the practice one day and
  came back for the puzzle on another.
- **`call-pressed` carries `consistent` and `shortestProof`; `practice-finished`,
  `puzzle-finished` and the attempt's result carry `correct` and `consistent`.** The shortest proof
  is never in a view.
- **Statistics: the practice is a funnel of distinct players per day (started, finished, started
  their first scored puzzle), replacing the two event counts.** Players, not events: a player who
  leaves the practice and comes back would otherwise count twice.
- **"Solved" in the statistics became "3 of 3 correct"; the theory table shows the count, the
  rules left at the call, the reason or "(skipped)" and whether the useful card was shown.**
- **"Pressed Show a useful card" is counted against the players who were offered it** (saw the
  result with more than one rule left), so the share means something.
- **The reason table by rules left has fixed rows (three answers, skipped, left at the question)
  per day and the columns 1, 2, 3, 4 and 5 or more.** Fixed rows make the days easy to compare;
  with five or more rules left a call is close to a guess, so finer columns add nothing.
- **Runs logged before these counts existed (only in the test partition) show "-" and are left
  out of the counts by rules left.** Nothing is recomputed from today's puzzle data, which changed.
- **The browser steps for this experiment live in `scripts/lib/judge-steps.mjs`, shared by the
  full browser pass and a new, shorter `npm run verify:judge`.** The short one plays the brief's
  three runs and compares fingerprints of the real players' log and statistics before and after;
  it takes the address from `LAB_SITE` too and prints neither address nor token, so it can check
  the deployed site. Expected results are computed from the experiment's own modules and also
  checked against the brief's sentences written out in the scripts.
- **Every scripted run uses a new browser profile, so the server gives it a new anonymous id; one
  attempt per player per day stays exactly as it was.** The scripts never reuse or forge an id.
- **The browser pass's summary no longer records the server's address**, so running it against
  the deployed site writes nothing about the server, not even to the git-ignored `.verify/`.
- **Both browser scripts redact what they print and write (`scripts/lib/redact.mjs`): the token,
  the address and every query string.** Browser messages quote the page's URL, and the day
  override puts the token in the query; one such message was printed by the first deployed run.
- **The console-error checks leave out one message only: the Cross-Origin-Opener-Policy header
  being ignored on a plain-HTTP origin that is not localhost.** It describes the origin, not the
  page; any other console message still fails the check.

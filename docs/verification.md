# Verification

What was checked before the first deployment, how, and what could not be checked. Dates are
2026-12-11 (the day before the test starts). Screenshots and the JSON summary of the browser
pass are in `.verify/` (git-ignored); rerun the commands below to make them again.

## The Judge's Rule, changes before the first player

A second release on 2026-12-11 changed The Judge's Rule only (puzzle data, card colours, the
held-back line, the reason question before the reveal, the result, the useful card, the practice
result, logging, statistics). The shell did not change. What was checked for it:

- **Unit tests: 402 in 21 files, all passing.** New: the puzzle data is exactly the brief's; the
  existing verification tests pass for it; the shortest proofs are 1 (practice), 3, 2 and 2; no
  two scored days share a sequence of final verdicts (NO YES NO, YES NO NO, YES NO YES); the
  brief's cases exactly (day 1 with K, L, E: 8, 4, 2, 2 rules, "exactly two dots" and "at least
  two dots" left, card B with NO, "A card that would have settled it"; day 3 with no cards: nine
  rules, "A card that would have narrowed it down"; the practice with A, G, C: 5, 4, 2, 2 rules,
  "2 of 3 correct." and "You said NO to the striped triangle with one dot. The Judge said YES.");
  the view carries nothing derived from the answers until the reason is answered or skipped, also
  after a reload; answers and skips logged as different events; the useful card prefers the rivals
  that agree with the predictions (a case where that changes the card) and falls back to all of
  them; every call logs the rules still fitting and the shortest proof, which no view contains;
  `first-puzzle-started`; striped cards yellow, plain blue, stripes and outline kept; the
  statistics from a fixture log, including events logged before the new fields.
- **Lint, type check and build** pass. The built JavaScript contains no rule text, no puzzle data
  and no analysis code; the only match for "shortestProof" is the event description in the
  entry point, which names the log field.
- **Docker**: the image built with the unit tests inside, the container became healthy.
- **Browser pass against the container: 332 of 332 checks** (`npm run verify:browser`), at
  360 x 800 and 1366 x 768. New checks: the held-back line is visible under "Ask the Judge about"
  on the first screen before the first card (at 360 x 800 it ends 620 to 656 px down), in the
  practice and in every puzzle; every small pile card shows striped in yellow and plain in blue;
  at the reason question the four buttons are there and nothing is revealed (no stamps, count,
  rule, rules still fitting, Judge's line or share line anywhere on the page); the result's parts
  in the brief's order with the expected text; the theory shown as text (a theory with `<b>` in
  it); the useful card's title, card, verdict and sentence; no shortest proof on any screen.
- **The brief's three runs against the container: 121 of 121 checks** (`npm run verify:judge`):
  the practice with A, G, C to a wrong call; day 1 with K, L, E (reason answered, the useful card
  B); day 1 with K, L, B (reason skipped, "Only one rule still fit.", no useful card). Each run is a
  fresh browser with a fresh anonymous id, at both sizes, through the day override; the real
  players' log and statistics were the same before and after.
- **The scaffold test** still passes (a new experiment needs no shell change).
- **Deployed**: pushed as one release; Portainer's polling rebuilt the stack at that commit
  (unit tests included in the image build) and the container was healthy within the interval.
- **The brief's three runs on the deployed site, through the server port: 121 of 121 checks**,
  at 360 x 800 and 1366 x 768, six fresh identities in six fresh browsers, all through the day
  override (test partition). Run 3 showed "You called after 3 cards. Only one rule still fit."
  and "The Judge raises an eyebrow."; run 2's useful card was B with NO, "A card that would have
  settled it"; run 1's practice showed "2 of 3 correct." and the miss sentence.
- **The real players' data is unchanged**: the raw live log was byte for byte the same before the
  push and after the runs (6 events, all visits before day 1), and the live statistics were the
  same before and after the runs. (The statistics report itself differs from the previous
  release's, because this release changed the Judge's tables.)
- The first deployed run failed 6 of 121 checks on one browser message: Edge warns that it
  ignores the Cross-Origin-Opener-Policy header on a plain-HTTP address that is not localhost.
  That is about HTTP, not the page (the first deployment's check left it out too); the scripts now
  leave out exactly that message. Its text quoted the page address with the token, so both browser
  scripts now pass everything they print or write through a redactor (tested), and the local log
  of that run was deleted.
- Checked by eye in Edge at both sizes: the card colours in the piles and on the table, the
  practice result, the reason screen, the result with and without misses, the useful card, the
  statistics section (`.verify/flow-*`, `.verify/browser/`, `.verify/judge/`,
  `.verify/stats-judge-*`).

## Verified at the first deployment

### Unit tests: 375 tests in 20 files, all passing (`npm test`)

- **Graphic profile**: Chalkboard has exactly 16 distinct colors; WCAG AA for every text pairing
  used, 3:1 for the focus ring; every pair of colors at least 0.06 apart in OKLab; the profile
  document lists every hex value; type sizes are whole multiples of Jersey 10's native size; no
  color literal anywhere in `src/` or `experiments/` outside `palettes.ts`.
- **The Judge sprite**: converted at build time to palette roles (31 x 47, six Chalkboard roles).
  A PNG with an off-palette pixel stops the build with file, color and position; this was also
  tried on a real build with a magenta test pixel (the build failed as intended).
- **Test days**: day boundaries at local midnight in Europe/Stockholm, both daylight-saving
  changes (23- and 25-hour days), time zones ahead of and behind UTC, before day 1 and after
  the last day, the admin day override.
- **Shell**: anonymous ids (format, randomness, parity split close to 50/50), configuration
  errors (that never echo the admin token), rate limits, text and event size limits, JSONL
  storage and replay after a restart (a damaged last line is skipped), one attempt per player
  per experiment per day, finishing once, nothing about the request (address, user agent,
  headers) in the log, the override honoured only with the token and only in the test
  partition, statistics and log download behind the token.
- **The contract**: generic routes with fake experiments (open, act, finish, hidden next-day
  results, last results after the test, declared client events only), definition checks with
  clear messages, home order by id parity, home states, results from day 2, "soon" and "over".
- **Boundary**: no shell file (src/, index pages, build and Docker files) contains any
  experiment's id, folder, title or label; no experiment imports another; the shell imports no
  experiment file.
- **Server-only files**: a real client build contains no `*.server.ts` module; the built
  JavaScript was also searched for the rule texts ("exactly two dots", "striped squares",
  "at-least-two") with no match.
- **The Judge's Rule**: every verdict in the table recomputed from the rule and the card data;
  for every puzzle, every allowed rule that fits the two start cards can be told apart from the
  true rule by an investigation card, and none gives the same three final verdicts; 28 allowed
  rules, all different on the twelve cards; the server logic (practice once, timings, no retry,
  one reason, theory clipped, nothing revealed early); share lines never contain a rule word;
  the card art (12 distinct, symmetric, palette only); statistics from a fixture log.
- **Think Like Everyone Else**: 27 pictures, 24 x 24, all different, one-word labels; one final
  vote; the tally with ties, non-voters and empty days; votes hidden on the day; statistics
  from a fixture log.
- **Statistics (shell)**: visitors per day and in total, players seen only outside the test,
  started and finished per experiment, returning players' actions and opening order, one row
  per player: all from a fixture log with known answers.

### Lint and build

- `npm run lint` (Biome): no errors or warnings.
- `npm run build` (type check, then Vite): passes.

### Scaffolding a new experiment (`npm run test:scaffold`)

In a temporary copy of the repository: scaffolded one immediate and one next-day experiment;
no file outside the two new folders changed; type check, build and the whole unit suite (the
boundary test included) passed there; the server listed both, one was played through the API,
both had a statistics section; in headless Edge at 360 x 800 both were on the home screen, one
was played, and both sections were on the statistics page (`.verify/scaffold-*.png`).

### Docker

- `docker build`: the build stage runs `npm test` and `npm run build`; the image is
  `node:22-alpine` running the server's TypeScript with type stripping, as the `node` user.
- `docker compose up` with `LAB_PORT`, `LAB_START_DATE` (tomorrow), `LAB_ADMIN_TOKEN`: the
  container became healthy (`/healthz`), the start line names both experiments, and without the
  override the site reports day 0, "Opens soon".
- Data survived a rebuild and recreation of the container (494 events before and after), so the
  named volume works.
- The container log holds only the start line: no addresses, no user agents.

### Browser pass: 222 of 222 checks (`npm run verify:browser`)

Run against the Docker container, in headless Edge, at 360 x 800 (touch emulation, device
pixel ratio 2) and at 1366 x 768 (mouse, ratio 1). Three simulated players, each with its own
browser profile, over days 0 to 4 through the admin day override (test partition only):

| Day | p1 | p2 | p3 |
|-----|----|----|----|
| 0 | | "Opens soon." | |
| 1 | practice, puzzle solved after 2 cards, theory, reason, share; votes Mug | votes Mug | practice only (puzzle left in progress); votes Lamp |
| 2 | tally first ("You thought like everyone else."), puzzle wrong after 1 card; votes Kettle | tally only | tally ("You did not think like everyone else."), puzzle solved after 4 cards; votes Pan |
| 3 | votes Cat without the tally; puzzle solved after 3 cards | visits only | tally; votes Owl |
| 4 | "The test is over, thank you."; the last tally | the last tally ("You did not vote that day.") | |

Checked on the way: the home screen lists two separate actions in the player's own order (by
id parity) with the right states ("Not started", "In progress", "Done", "Not voted", "Voted",
"Not opened", "Opened"); "Yesterday's tally" from day 2 only; the practice is shown exactly
once per player; results, share lines and tally counts (against the test partition's earlier
votes), winners and ties, own pick and the sentence; votes final and nothing about others shown
on the day; the statistics page shows every section, one row per player and the right cells;
no horizontal overflow on any screen; every pixel of every canvas is a Chalkboard color, drawn
at whole device pixels; no cookie, nothing in browser storage but the one id; no requests to
other hosts; no console errors.

### The deployed site

The Git-based Portainer stack `duncederby-lab` was created from `main` with polling every 5
minutes; the server built the image (unit tests included) and the container became healthy.
Opened through the stack's host port from this machine, in headless Edge at 360 x 800 and
1366 x 768:

- `/healthz` answers `ok`;
- a normal visitor sees "Opens soon." (the start date is the day after deployment);
- through the admin day override, the practice puzzle was played to the end (two cards asked,
  a theory typed, three predictions, "The rule: striped.", "Solved", "Called it after 2 cards");
- no requests to other hosts, no console errors;
- the statistics API answers with the stack's admin token and refuses a wrong one (401);
- polling works: a documentation commit pushed afterwards was picked up by Portainer without any
  manual step, rebuilt and redeployed, and the container was healthy again within the polling
  interval.

The two "Opens soon." visits are in the real log as two players seen before day 1; the
statistics count them only in the line "Seen only outside the test days". The practice puzzle
went to the test partition.

Earlier during development the same screens were checked by eye at 360 x 800 and 1366 x 768
(`.verify/walk-*`, `vote-*`, `home-*`, `stats-*`), including the verdict reveal with normal
motion.

## Not verified

- **Real phones and other browsers.** Only Chromium (Edge) was used, with emulated touch. Safari
  on iOS and Firefox were not tried; nothing browser-specific is used, but that is not proof.
- **The clipboard on a real device.** The share button falls back to selecting the line when the
  clipboard is refused; in headless Edge only that the status line appears was checked.
- **A real midnight.** Day changes were tested with fixed clocks and the override, not by waiting
  for midnight on a running server; a puzzle open across midnight is refused with a message (unit
  tested) rather than played into the next day.
- **Load.** The server appends synchronously to files in one process; that is plenty for a small
  known group, but no load test was run.
- **Screen readers.** Cards, pictures and buttons have labels and the reveal is in a polite live
  region, but no screen reader was used.
- **Whether players understand the copy.** That is what the test is for.
- **HTTPS and the domain.** The container serves plain HTTP; a reverse proxy, if any, was not
  part of this work. Behind one, the security headers still apply.

## How to run the checks

```sh
npm test
npm run lint
npm run build
npm run test:scaffold
LAB_PORT=8093 LAB_START_DATE=2026-12-12 LAB_ADMIN_TOKEN=<a long local token> docker compose -p duncederby-lab-verify up -d --build
LAB_ADMIN_TOKEN=<the same token> npm run verify:browser -- http://localhost:8093
LAB_ADMIN_TOKEN=<the same token> npm run verify:judge -- http://localhost:8093
docker compose -p duncederby-lab-verify down
```

Both browser scripts write to the server's test partition only. Against a server that already
has test-partition votes, tally counts are checked relative to those earlier votes.
`verify:judge` also takes the address from `LAB_SITE`, and prints neither the address nor the
token, so it can be run against the deployed site.

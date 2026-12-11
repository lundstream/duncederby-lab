# Plan

Work items from the brief, with status. Updated after every item.

| # | Item | Status |
|---|------|--------|
| 1 | Foundation: layout, TypeScript, lint, Vitest, CLAUDE.md, decisions.md, plan.md, README | Done |
| 2 | Graphic profile copied and adapted, palette check, Judge sprite conversion | Done (build stops on an off-palette pixel, checked with a test PNG) |
| 3 | Shell basics: anonymous ids, day logic with tests, one attempt per day, storage, logging, health endpoint | Done |
| 4 | The Judge's Rule: card and puzzle data with both verification tests, server logic, screens including practice | Done (played in Edge at 360 x 800) |
| 5 | Think Like Everyone Else: the 27 pictures, voting, hidden collection, next-day tally | Done (three votes and a tally checked in Edge) |
| 6 | Home screen and "Yesterday's results" | Done (days 0, 1, 2 and 4 checked in Edge) |
| 7 | Statistics page: shell part, both experiment sections, log download | Done (fixture tests; page checked in Edge with both partitions) |
| 8 | Extract the contract: one entry point per experiment, no names in the shell, docs/adding-an-experiment.md, `npm run new-experiment`, scaffold test, what was not generalised | Done (scaffold test passes: two new experiments on the home screen and in the statistics, no shell file changed) |
| 9 | Verification: unit tests, build, Docker image, headless browser pass at 360 x 800 and 1366 x 768 (three players, three days), docs/verification.md | Done (375 unit tests; 222 of 222 browser checks against the container; scaffold test passes) |
| 10 | Deployment: push, Git-based Portainer stack `duncederby-lab` with polling, free host port, generated admin token, start date tomorrow, verify by playing the practice puzzle | Done (stack built and healthy; practice puzzle played through the host port at both sizes) |

## The Judge's Rule before the first player

Changes to the experiment only, in priority order. Items 1 to 7 must be live before the first real
player; 8 and 9 may wait. Shipped as one release (one push); the experiment is not changed again
during the three test days.

| # | Item | Status |
|---|------|--------|
| 1 | Puzzle data: day 2 in a new order, new cards for day 3; shortest-proof and no-repeated-verdicts tests | Done (shortest proofs 1, 3, 2, 2; all verification tests pass) |
| 2 | Striped shapes yellow with dark stripes, plain shapes solid blue | Done (contact sheet reviewed at pile and table size) |
| 3 | "Three cards are held back for the final verdicts." under "Ask the Judge about" | Done (on the first screen at 360 x 800; browser check added) |
| 4 | The reason question after the predictions are locked and before anything is revealed, with "See result" | Done (server withholds everything until the question is answered or skipped; tested) |
| 5 | The new result screen: count, misses, theory, rule, rules still fitting, the Judge's line, share line | Done (wording in `text.ts`, tested as shown) |
| 6 | "Show a useful card" | Done (the brief's day 1 and day 3 cases are unit tests) |
| 7 | The practice result: count, misses, rule, rules still fitting, "Play today's puzzle"; practice funnel events | Done (the brief's practice case is a unit test) |
| 8 | Log the consistent rules and the shortest proof at every call | Done (in `call-pressed`; never in a view) |

Items 4 to 8 change the same files (logic, view, screens) and went into one commit.

Verification: unit tests, lint, build, Docker image, browser pass 332 of 332 and the brief's
three runs 121 of 121 against the container, scaffold test. Deployed; the brief's three runs
121 of 121 on the deployed site, real players' data unchanged. See docs/verification.md.
| 9 | Statistics for the above | Done (fixture tests; page checked in Edge at both sizes) |

## Notes

- Commit after each completed numbered item. Never stop inside an item.

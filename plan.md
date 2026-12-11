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

## Notes

- Commit after each completed numbered item. Never stop inside an item.

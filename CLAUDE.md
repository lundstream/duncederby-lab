# Dunce Derby lab

The lab tests new daily game ideas for Dunce Derby on real people over the internet, cheaply. It
is a test instrument, not a product: keep it small, correct and honest. The measurements are the
point.

Two parts:

1. **The shell** (`src/`): anonymous players, test days, one attempt per day, storage, logging,
   statistics, the home screen, the look and deployment. It never names a specific experiment.
2. **Experiments** (`experiments/<id>/`): small self-contained games with one entry point
   (`index.ts`) each. No experiment imports from another. Adding one must not change the shell.
   See `docs/adding-an-experiment.md`.

The recurring cast: a Host, and a Judge who is bald, has a moustache and heavy eyelids, and is
never impressed.

## Hard rules

- **This repository is public.** Never write server addresses, internal host names, IP addresses,
  tokens or keys into any file, commit message, decisions.md, plan.md, this file or the README.
  Never print tokens. Refer to the server only as "the Portainer server". `PORTAINER_URL` and
  `PORTAINER_TOKEN` are read from the user environment only, never from or into a file.
- **Privacy.** No accounts, no names, no email, no IP addresses or user agents stored (also not in
  server logs), no third-party analytics or requests, no cookies. The only thing in browser
  storage is one anonymous random id.
- **Art.** All artwork is original pixel art in the Chalkboard palette, whole-number
  nearest-neighbor scaling, no antialiasing. No existing emotes, memes, mascots, logos or
  copyrighted characters. **Never draw a dunce cap anywhere on this site**: the cap belongs to a
  loser in the real game and is never decoration.
- `docs/reference/` stays out of Git, the built site and the Docker image.
- User-facing text is English, short and neutral. No en dashes or em dashes: use a comma, a colon
  or rephrase.
- Phone first: everything works at 360 x 800 with touch, and on desktop.
- Nothing reminds or nudges: no streaks, no countdowns, no notifications.
- Colors only through palette roles (`var(--c-<role>)` in CSS, role names in sprites); hex values
  live only in `src/profile/palettes.ts`.

## Commands

| Command | What it does |
|---------|--------------|
| `npm install` | Install dependencies (Node 22.6 or newer). |
| `npm run dev` | Server on :8091 (restarts on change) and Vite on http://localhost:5173. |
| `npm test` | Unit tests (Vitest). |
| `npm run lint` | Biome lint. |
| `npm run build` | Type check and build the client into `dist/`. |
| `npm start` | Production server: API and `dist/` on PORT (default 8091). |
| `npm run new-experiment <id>` | Scaffold a working minimal experiment in `experiments/<id>/`. |
| `npm run test:scaffold` | Scaffolds an experiment into a temporary copy, builds, serves and checks it. |
| `LAB_ADMIN_TOKEN=<server token> npm run verify:browser -- <url>` | Headless Edge/Chrome pass through the day override (test partition): three players, days 0 to 4, 360 x 800 and 1366 x 768. Screenshots in `.verify/browser/`. |
| `LAB_ADMIN_TOKEN=<server token> npm run verify:judge -- <url>` | The Judge's Rule: three runs with fresh ids at both sizes (test partition), and a check that the real players' data did not change. Prints no address or token. |
| `docker compose up -d --build` | Production image on http://localhost:8091 (`LAB_PORT` to change). |

## Where things live

| Path | Contents |
|------|----------|
| `src/shared/contract.ts` | **The experiment contract**: `defineExperiment`, server logic and screen contexts, definition checks. |
| `src/profile/` | Graphic profile copied from the landing page (Chalkboard, Jersey 10, pixel grids, UI CSS, build-time sprite conversion). |
| `src/shared/` | Code used by both sides: contract, test days, log format, home view, statistics blocks. |
| `src/server/` | Fastify server: config, storage, attempts, experiment discovery and routes, home, statistics, `testing.ts` (`testLab`). |
| `src/client/` | Player app (home, play and results pages, discovery by glob) and the kit experiments build screens with (`kit/`). |
| `src/stats/` | The statistics page (separate entry `/stats/`, admin token). |
| `src/build/` | The Vite plugin that keeps `*.server.ts` files out of the browser. |
| `src/boundary.test.ts` | Fails if the shell names an experiment or experiments import each other. |
| `experiments/<id>/` | One folder per experiment, entry point `index.ts`; guide in `docs/adding-an-experiment.md`. |
| `scripts/experiment-template/` | What `npm run new-experiment` copies. |
| `assets/sprites/` | Finished sprites (PNG), converted to palette-role grids at build time. |
| `scripts/` | Dev runner, scaffolder, browser verification, CDP driver. |
| `docs/` | Graphic profile, adding an experiment, verification record. |
| `decisions.md` | Every decision the brief did not settle, with a reason. |
| `plan.md` | Work items and status. |

## Working agreements

- Commit after each completed work item in `plan.md`; never stop inside an item. Commit messages
  go through a file (`git commit -F <file>`).
- Keep `decisions.md` and `plan.md` current.
- Check visual changes in a real browser (`scripts/lib/cdp.mjs`), not only with tests.

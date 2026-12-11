# Dunce Derby lab

The lab is where new daily game ideas for Dunce Derby are tested on real people over the internet,
cheaply. A small group gets one link. Each test day they can play the day's experiments, once
each; the lab records what they choose to do, anonymously, and a statistics page shows the
results.

- **The shell** (`src/`) does what every experiment needs: anonymous players, test days, one
  attempt per day, storage, logging, statistics, the home screen, the look and deployment.
- **Experiments** (`experiments/<id>/`) are small self-contained games that plug into the shell.
  The first test has two: *The Judge's Rule* and *Think Like Everyone Else*.

No accounts, no cookies, no third-party requests. The only thing stored in the browser is one
anonymous random id.

## Requirements

- Node.js 22.6 or newer (the server runs its TypeScript with Node's type stripping).
- For Docker: Docker with Compose v2.
- For the browser checks: Microsoft Edge or Google Chrome (or set `BROWSER` to a Chromium binary).

## Install and test

```sh
npm install
npm test          # unit tests
npm run lint      # Biome lint
npm run build     # type check + client build into dist/
npm run test:scaffold   # scaffolds two experiments in a temporary copy, builds, serves, checks in Edge/Chrome
```

The browser pass plays three simulated players through all test days against a running server
(for example the Docker container), through the day override, so it needs that server's admin
token. Everything it does goes to the test partition:

```sh
LAB_ADMIN_TOKEN=<the server's token> npm run verify:browser -- http://localhost:8091
```

A shorter check plays three runs of The Judge's Rule, each with a fresh anonymous id, and confirms
that the real players' log and statistics did not change. It prints neither the address nor the
token, so it can also check the deployed site:

```sh
LAB_ADMIN_TOKEN=<the server's token> npm run verify:judge -- http://localhost:8091
```

What was verified, and what was not, is in [docs/verification.md](docs/verification.md).

## Run locally

Development, with reload on change:

```sh
npm run dev       # open http://localhost:5173 (Vite), API on :8091
```

Production build on one port:

```sh
npm run build
npm start         # http://localhost:8091
```

Without `LAB_START_DATE` the test starts today. To see another day, set the variables (see below),
for example in PowerShell:

```powershell
$env:LAB_START_DATE = "2026-12-12"; $env:LAB_ADMIN_TOKEN = "choose-a-long-random-string"; npm start
```

or in a POSIX shell:

```sh
LAB_START_DATE=2026-12-12 LAB_ADMIN_TOKEN=choose-a-long-random-string npm start
```

Data is appended to JSONL files in `./data` (git-ignored). Delete the folder to start over.

## Run in Docker

```sh
docker compose up -d --build                    # http://localhost:8091
LAB_PORT=9000 docker compose up -d --build      # another host port
docker compose logs -f lab
docker compose down                             # stop; data stays in the named volume
docker compose down -v                          # stop and delete the data volume
```

The image runs the unit tests and the build before it is created. Data is kept in the named volume
`lab-data`, mounted at `/data` in the container.

## Environment variables

| Variable | Default | Meaning |
|----------|---------|---------|
| `LAB_START_DATE` | today | Day 1 of the test, `YYYY-MM-DD`, in `LAB_TIMEZONE`. Before it the site shows "Opens soon". |
| `LAB_DAYS` | `3` | Number of test days. After the last day the site shows "The test is over, thank you". |
| `LAB_TIMEZONE` | `Europe/Stockholm` | IANA time zone in which a test day starts at midnight. |
| `LAB_ADMIN_TOKEN` | none | Protects the statistics page and the day override. Without it both are off. Never commit a value. |
| `PORT` | `8091` | Port the server listens on (inside the container). |
| `LAB_DATA_DIR` | `./data` (`/data` in Docker) | Where the JSONL files are written. |
| `LAB_PORT` | `8091` | Docker Compose only: the host port. |

In Docker Compose, set them in a `.env` file next to `docker-compose.yml` (git-ignored) or in the
stack's environment in Portainer.

## Deploy as a Portainer stack from this repository

The image is built on the server from this public repository by `docker-compose.yml`. No
registry is needed.

1. In Portainer, open the environment and go to **Stacks > Add stack**. Name it
   `duncederby-lab`.
2. Build method **Repository**: URL `https://github.com/lundstream/duncederby-lab`, reference
   `refs/heads/main`, compose path `docker-compose.yml`, no authentication.
3. **Environment variables**: `LAB_PORT` (a free host port), `LAB_START_DATE` (day 1, YYYY-MM-DD),
   `LAB_ADMIN_TOKEN` (a long random string; generate one, keep it only here), and if needed
   `LAB_DAYS` and `LAB_TIMEZONE`.
4. Turn on **GitOps updates**, mechanism **Polling**, interval **5m**.
5. **Deploy the stack.** The first build takes a few minutes (install, unit tests, client build).
6. Check `http://<docker host>:<LAB_PORT>/healthz` answers `ok`. Before `LAB_START_DATE` the site
   says "Opens soon."

### Deployed with Portainer

The lab runs as the Git-based stack `duncederby-lab` on the Portainer server: branch `main`,
compose file `docker-compose.yml`, automatic updates by polling every 5 minutes. A push to `main`
is built, tested and deployed without manual steps; a failing test stops the build and leaves the
running site as it was. The host port, the start date and the admin token are stack environment
variables on the server, never in this repository.

- **Read the admin token or change the start date:** Portainer > the environment > **Stacks** >
  `duncederby-lab`. The stack page lists the **Environment variables** (`LAB_ADMIN_TOKEN`,
  `LAB_START_DATE`, `LAB_PORT`, ...). Edit a value there and press **Pull and redeploy** (or
  **Update the stack**) to apply it.
- **Statistics:** `http://<docker host>:<LAB_PORT>/stats/` and enter the token.

## Statistics

Open `/stats/` and enter the admin token (or open `/stats/?admin=<token>`). The page shows, per
day and in total, who visited, what was started and finished, what returning players did and in
which order, one row per player, and one section per experiment. It also downloads the raw log.

## Day override for checks

`/?day=2&admin=<token>` shows the site as on test day 2. Everything done under an override is
written to a separate test partition (`data/test/`), so checks never mix with real players. The
statistics page can show either partition.

## Adding an experiment

```sh
npm run new-experiment my-idea
```

creates a working minimal experiment in `experiments/my-idea/` that appears on the home screen and
in the statistics without any change to the shell. The full guide is
[docs/adding-an-experiment.md](docs/adding-an-experiment.md).

## Documents

- [docs/graphic-profile.md](docs/graphic-profile.md): palette, font, pixel rules.
- [docs/adding-an-experiment.md](docs/adding-an-experiment.md): step by step.
- [docs/verification.md](docs/verification.md): what was verified and what could not be.
- [decisions.md](decisions.md), [plan.md](plan.md).

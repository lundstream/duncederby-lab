# Adding an experiment

An experiment is one folder, `experiments/<id>/`, with one entry point, `index.ts`. The shell
finds it by itself: the server reads the `experiments/` folder at start, the browser build globs
it. Adding an experiment never changes a file in `src/`; a test (`src/boundary.test.ts`) fails if
the shell names an experiment or if one experiment imports another.

This guide goes from an idea to a deployed experiment.

## 1. Decide what you want to learn

Write down, before any code:

- **The question** the experiment answers, as one question ("Do players come back to vote again,
  or only to look at yesterday's result?").
- **The stop criterion**: what you would see in the statistics that tells you to stop ("Players
  open the tally but do not vote again.").
- **Verdict timing**: does the player learn the outcome at once (`immediate`), or the next day
  from everyone's answers (`next-day`)?
- **The events**: what the player does that you need to count. Every number in your statistics
  section must come from an event.

Both texts go into the entry point and are shown above the experiment's statistics.

## 2. Scaffold it

```sh
npm run new-experiment my-idea                 # outcome at once
npm run new-experiment my-idea -- --next-day   # outcome the next day, with a results page
npm run new-experiment my-idea -- --title "My idea"
```

The id is lower case letters, digits and dashes, and becomes the folder name. The scaffolder
writes a working minimal experiment (each day the player picks one of two options) for days 1 to
`LAB_DAYS` (default 3):

| File | What it is | Runs where |
|------|------------|------------|
| `index.ts` | The entry point: the definition the shell reads. | both |
| `content.server.ts` | The content of each test day. | server only |
| `logic.server.ts` | Server logic: start, action, finish, view (and results). | server only |
| `stats.server.ts` | The experiment's section on the statistics page. | server only |
| `view.ts` | Types of what the browser sees, shared by logic and screens. | both |
| `screens.ts` | The play screen (and the results screen for next-day experiments). | browser |
| `style.css` | The experiment's own styles. | browser |
| `logic.test.ts` | Tests through the real shell. | tests |

Run it at once: `npx vitest run experiments/my-idea`, then `npm run dev` and open
http://localhost:5173. The new action is on the home screen and its section is on `/stats/`.

## 3. The entry point

`index.ts` default-exports `defineExperiment({...})` from `src/shared/contract.ts`:

| Field | Meaning |
|-------|---------|
| `id` | Same as the folder name. Used in URLs, the log and the statistics. |
| `title` | Shown on the play screen and above the statistics section. |
| `question`, `stopCriterion` | See step 1. Shown on the statistics page. |
| `verdict` | `'immediate'` or `'next-day'`. |
| `labels.play` | The home screen action, "Today's ...". |
| `labels.states` | The action's state in words: `none` (not opened today), `started` (opened, not finished), `finished`. |
| `labels.results`, `labels.lastResults` | Next-day only: the results action ("Yesterday's ...") and its label after the test ("The last ..."). |
| `days` | Content per test day, `{ 1: ..., 2: ..., 3: ... }`. Every day from 1 to `LAB_DAYS` must be there, or the server refuses to start and says which day is missing. |
| `server` | The server logic (section 5). |
| `stats` | The statistics section (section 8). |
| `screens` | `() => import('./screens.ts')`: loaded in the browser when first opened. |
| `events` | Every event the experiment logs, with who logs it and what it means (section 7). |

The server checks every definition at start (`definitionProblems` in `src/shared/contract.ts`)
and stops with a list of what is missing.

## 4. Content and secrets

Files named `*.server.ts` never reach the browser: the browser build replaces each one with
`export default null` (`src/build/server-only.ts`), and `src/build/server-only.test.ts` checks a
real build. So:

- Put answers, rules and anything the player must not see yet in a `*.server.ts` file, and import
  it in `index.ts` by its **default export** (`import days from './content.server.ts'`). A named
  import from a server file in browser code fails the build, on purpose.
- Content the browser needs anyway (pictures, labels) can live in a normal file.
- The browser only ever sees what `view` and `results` return. Check in a test that a view does
  not contain what it must not.

The repository is public: anything in it, server-only or not, can be read on GitHub. Server-only
keeps secrets out of the players' browsers, not out of the repository.

## 5. Server logic

```ts
const server: ExperimentServer<Content, State, Result> = {
  start(ctx) { return initialState },
  action(ctx, state, input, finished) { return { state: next, finish: true } },
  finish(ctx, state) { return result },
  view(ctx, state, finished) { return whatTheBrowserSees },
  results(ctx) { return publicResults },   // next-day experiments only
}
export default server
```

- **One attempt per player per day.** The shell creates it the first time the player opens the
  action on a test day (`start`), stores the state after every action, and finishes it once.
  `start` is not called before day 1 or after the last day.
- **`ctx`** has `day`, `now`, `player`, `content` (today's content), `previous` (the player's
  attempts on earlier days, with their states and results) and `log(type, data)`.
- **`action`** receives whatever the screen sent. Validate it; throw `PlayerError('message')` to
  refuse (the player sees the message). Return `finish: true` when the attempt has its outcome;
  the shell then calls `finish` once and logs `attempt-finished` with the result. `action` is
  also called on finished attempts (for a question after the result, for example): refuse what
  is not allowed then.
- **State and result are plain JSON.** They are stored as they are.
- **Times**: use `ctx.now` and store times in the state; the server's clock is the one that counts.
- **`results`** (next-day only) gets `day` (always before today), that day's `content`, the
  `player` and every finished attempt of that day (`attempts`, each with `player`, `state` and
  `result`). The shell never calls it for today or a later day, so answers stay hidden until the
  day after. After the test it is called for the last test day.

Several steps inside one day (a practice round, a question after the result) belong in the state
of the one attempt; see `experiments/judge-rule/logic.server.ts`.

## 6. Screens

`screens.ts` default-exports `{ play, results? }`. Each gets a context from the shell:

| Play context | |
|---|---|
| `root` | The element to render into. |
| `day`, `title` | Today's test day and the experiment's title. |
| `view` | What the server's `view` returned. |
| `act(input)` | Sends an action; resolves to the new view, or throws with the server's message. |
| `log(type, data)` | Logs one of the experiment's declared client events. |
| `shareBox(line)` | The shell's share box: copies a one-line result and logs `share-copied`. |
| `home()` | Back to the home screen. |

The results context has `root`, `day` (the day the results are about), `title` (the home
screen's label), `view`, `log` and `home`.

Build screens with the shell's kit and the profile:

- `src/client/kit/dom.ts`: `h(tag, props, ...children)`, `mount`, `sleep`, `reducedMotion`.
- `src/client/kit/pixels.ts`: `pixelCanvas(grid, scale)` draws pixel art at a whole-number scale,
  `judgeCanvas(scale)` draws the Judge, `sprite(id)` gives a finished sprite from `assets/sprites/`.
- `src/profile/grid.ts`: pixel grids from rows of characters (`gridFromRows`) or code.
- CSS classes from `src/profile/css/ui.css`: `btn` (with `btn--secondary`, `--quiet`, `--yes`,
  `--no`, `--wide`), `panel`, `card`, `badge`, `stamp` (`stamp--yes`, `stamp--no`), `stack`,
  `cluster`; from `src/client/app.css`: `topbar`, `back`, `lead`, `muted`.

Rules that hold for every screen (see `CLAUDE.md` and `docs/graphic-profile.md`):

- Colors only as `var(--c-<role>)` in CSS and role names in pixel art; never a hex value (a unit
  test scans for them). Prefix your CSS classes with the experiment id.
- All art original pixel art in the Chalkboard palette, whole-number scaling. **No dunce caps.**
- Phone first: check it at 360 x 800 with touch.
- English, short, neutral text; no en dashes. Nothing that reminds or nudges: no streaks, no
  countdowns, no "come back tomorrow".
- A share line must be built from the outcome only and never reveal the day's answer. Test that.

## 7. Events

Declare every event in `index.ts`:

```ts
events: {
  'option-picked': { from: 'server', about: 'The player picked an option: option.' },
  'question-shown': { from: 'client', about: 'The question was shown.' },
}
```

- Server events are logged with `ctx.log(type, data)` in the server logic. An undeclared one is
  still written, with a warning in the server log.
- Client events are logged with `ctx.log(type, data)` in the screens. The server refuses types
  that are not declared with `from: 'client'`.
- Every line in the log gets the anonymous id, the experiment, the test day and the time. Text is
  clipped to 300 characters and data to 4000 bytes, and requests are rate limited per id.
- The shell logs by itself, for every experiment: `opened` (`action: 'play'` or `'results'`),
  `attempt-started`, `attempt-finished` (with the result) and `share-copied`.

## 8. Statistics

`stats.server.ts` default-exports `stats(events, days)`, which gets the experiment's events (its
own and the shell's) and returns blocks: `{ kind: 'text', text }` and
`{ kind: 'table', caption, columns, rows }`. The page shows them under the question and the stop
criterion, followed by the list of declared events. Helpers in `src/shared/stats.ts`: `median`,
`mean`, `share` ("3 of 4 (75 %)"), `formatMs`, `shortId`, `testDays`.

The shell's own section already shows, for every experiment, how many players started and
finished each day, what returning players opened and in which order, and one row per player.

Test your section with a fixture log, as `experiments/judge-rule/stats.test.ts` does.

## 9. Test

- `npx vitest run experiments/my-idea`: your tests. `testLab([experiment])` from
  `src/server/testing.ts` runs the real shell with a temporary data folder and a settable clock;
  `lab.player('a')` acts as a player (`open`, `act`, `results`, `event`, `home`), `lab.setNow()`
  moves the day, `lab.stats()` returns the statistics.
- `npm test`: everything, including the boundary test and the check that server-only files stay
  out of the browser build.
- `npm run lint` and `npm run build`.

## 10. Try it in a browser

```sh
npm run dev
```

Open http://localhost:5173. To see another test day, start the server with an admin token
(`LAB_ADMIN_TOKEN=some-long-local-token npm run dev`) and open
`http://localhost:5173/?day=2&admin=some-long-local-token`. Everything done that way goes to the
test partition (`data/test/`) and never mixes with real players. The statistics page,
`/stats/?admin=...`, can show the test partition.

## 11. Deploy

Commit the folder and push to `main`. The Portainer stack polls the repository every 5 minutes,
builds the image (unit tests included) and redeploys. If the build or a test fails, the running
site stays as it was.

## Removing an experiment

Delete its folder and push. Its events stay in the log; its section disappears from the page.

## If the shell seems to be in the way

Do not change `src/` for one experiment. Write down what you needed in `decisions.md` ("not
generalised" lists what was left out on purpose and why); a change to the shell is a decision of
its own, made for every experiment.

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

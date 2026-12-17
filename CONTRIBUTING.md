# Contributing

Thanks for your interest in Proovit. This is a small project, so the process
is light:

1. **Open an issue first** for anything bigger than a small fix, so we can
   check it fits before you put time into a pull request. A typo, a dead link
   or an obvious bug can go straight to a pull request.
2. **Run the checks before you open a pull request.** From `game/`:
   `npm ci`, then `npm run typecheck` and `npm test`. They need to pass.
3. **Keep pull requests focused.** One change per pull request is easier to
   review and easier to revert.
4. **Follow the existing patterns.** If you are not sure why something is
   done a particular way, ask in the issue.
5. By submitting a pull request you agree that your code is licensed under
   the [MIT licence](LICENSE) and your writing and art under
   [CC BY 4.0](LICENSE-CONTENT).

## House rules for the game

These come from [`game/docs/style-guide.md`](game/docs/style-guide.md) and
[`game/docs/architecture.md`](game/docs/architecture.md). Read them before
changing the game.

- **Every player-facing string lives in the catalogue**, in
  `game/src/content/strings/en-GB/`. Do not write child-facing text in code.
  The string lint (and its tests) enforces the voice rules. A few lines in the
  grown-ups' area (the maths map and group practice summaries in
  `game/src/app/shell/parent/`) are still written inline; they are known
  exceptions, and new text should go in the catalogue.
- **Tune through the registry.** Anything that is a feel value or a learning
  constant goes through `game/src/tuning/index.ts`, not a literal in a view.
- **Respect the layers.** The learning core in `game/src/core/` has no DOM and
  no Three.js and must stay deterministic. The architecture doc says which
  layer may import which.
- **Log decisions.** If you make a design decision, add an entry to
  [`game/docs/decisions.md`](game/docs/decisions.md) with the reasoning.
- **British English**, plain, warm and honest, in docs and in the game.

## What we won't merge

Little Acres makes some commitments on purpose, and a change that breaks one
will be declined however well it is made:

- no visible timers, streaks, leaderboards, loot boxes, ads, in-app purchases
  or notifications that call a child back;
- no accounts, analytics or telemetry, and nothing sent off the device other
  than the optional bring-your-own-key AI extras, which stay off until a
  grown-up adds a key;
- no feedback that says a child is "wrong" or shames them.

The full list, and the reasons for it, are on the
[safety and privacy page](site/safety/index.html).

Security problems go through [SECURITY.md](SECURITY.md), not a public issue.

# #1255 Add a shared package that computes goal-level targets and status

- Issue: [#1255](https://github.com/sirloinbh/project-standards/issues/1255) (parent [#1253](https://github.com/sirloinbh/project-standards/issues/1253))
- Branch: `feat/1255-goal-levels-package`
- Model: [ADR-0032](../adr/0032-goal-levels.md)

## Changes — 2026-11-29

New package `packages/goal-levels` (`@sirloinbh/goal-levels` 1.0.0). Pure functions with no imports, no dependencies, and no peer dependencies:

| Function | What it does |
|---|---|
| `progress`, `levelTargets`, `roundToUnit` | Targets for Lv0 to Lv11 on the log, linear, exponential (base 1.6), geometric, and table curves. Each target is rounded to the unit without float noise, and Lv0 and Lv11 are kept exact |
| `curveRate`, `holdRate`, `milestoneRate`, `levelRate`, `statusOf`, `reached` | Achievement rate for both directions. A rounded target equal to the baseline gives 1 or 0 instead of dividing by zero. Milestones count cumulatively. A level's rate is its lowest metric rate. Status is over, met, partial, or missed |
| `levelDates`, `levelBlocks`, `isLate` | Lv0 plus 11 calendar years (default 2026-11-29 / 2027-01-01). Each level splits into four 12-week plans with a review week after each. End dates are exclusive |
| `replan` | Recomputes Lv*k*+1 to Lv11 from an actual value to the unchanged final value on the same curve. A table metric throws |

Bad input (unknown curve, level outside 0..11, impossible date, non-positive geometric values) throws `TypeError` or `RangeError`.

Review round 1 fixed two edge cases. A float midpoint such as `roundToUnit(0.15, 0.1)` now rounds up. `levelBlocks` accepts only a 364 to 366-day level, and Lv0 has no blocks.

Also changed:

- `scripts/test/packages.test.mjs` expects five packages.
- The package table in `docs/design.md` lists the new package.

Not in this PR:

- Adding the package to `versions.json` and to the app profile in `sync.config.json` waits for its first release. The release tag push is a user step, so a downstream install never points at an unpublished version.

## Verification

- `node --test scripts/test/goal-levels.test.mjs`: 12 passed (made-up numbers only).
- `npm test`: 728 passed, 1 failed. The failure is `scaffold.test.mjs` "without features.contract ... still passes standards-check", which fails the same way on a clean `origin/main` on this Mac (a known Mac-only failure; CI on Linux is the check of record).
- `registry:check`, `docs:check`, `self:check`, `packages:check`, `workflows:check`, `secrets:check`, `links:check`: pass.

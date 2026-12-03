# #1340 Mutation testing pilot

- New `scripts/mutation-pilot.mjs` (script-based mutator, Node built-ins) and `scripts/test/mutation-pilot.test.mjs`.
- Pilot on `packages/goal-levels`: 95 % killed before, 99 % after three new tests in `scripts/test/goal-levels.test.mjs` for the real gaps (geometric final 0, lower band edge of `holdRate`, `baselineOf` and `finalOf`). The last survivor is an equivalent mutant.
- New `docs/research/mutation-testing.md` with the score, the survivors and the recommendation (run on demand for new pure modules, not weekly).
- Verification: `npm run check`.

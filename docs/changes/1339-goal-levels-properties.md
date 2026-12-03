# #1339 Property-based tests on the goal-levels package

- New `scripts/test/goal-levels-properties.test.mjs`: six properties, 300 seeded random cases each, `node:test` only (no new dependency).
- New `docs/research/property-based-tests.md`: what the properties cover, the result (no bug found) and a recommendation on where to spread the approach.
- Not done: a pilot in an app repo (workout-memo progression); the note names it as the next step.
- Verification: `npm run check`.

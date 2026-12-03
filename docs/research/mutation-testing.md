# Mutation testing pilot (#1340)

## What was done

`scripts/mutation-pilot.mjs` is a small script-based mutator (Node built-ins only, so no StrykerJS and no dependency). It changes one operator or boundary at a time in a target file (`>=` to `>`, `&&` to `||`, `Math.round` to `Math.floor`, `true` to `false`, and so on) inside a temp copy of the repo, runs the tests, and counts a mutant as *killed* when a test fails and as *survived* when all tests still pass. The repo itself is never changed. Run: `node scripts/mutation-pilot.mjs --limit 80 --seed 1`. The target was `packages/goal-levels/index.mjs` (ADR-0032), the pure domain module with example tests (#1339 added property tests).

## Result

| Run | Mutants | Killed | Score |
|---|---|---|---|
| Before: example tests and property tests | 80 (seeded sample of all sites) | 76 | 95 % |
| After: three small tests added | 80 | 79 | 99 % |

The 4 survivors were all real or equivalent, none was noise:

| Survivor | Verdict | Fix |
|---|---|---|
| `final <= 0` to `< 0` in the geometric check | a boundary no test touched | test: a geometric metric with a final value of 0 is rejected |
| `holdRate`: `actual >= band.min` to `>` | the lower edge of the band was never tested (only the upper edge) | test: both edges of the band count as inside |
| `finalOf`: `=== 'table'` to `!==` | `finalOf` and `baselineOf` had no direct test | test: both read curve and table metrics correctly |
| `statusOf`: `rate >= t.min - 1e-9` to `>` | equivalent: the `1e-9` tolerance makes the two behave the same for every real rate | none |

The property tests alone killed no extra mutant the example tests had not: the survivors were all exact-boundary cases, which random numbers almost never hit. Properties and boundary examples complement each other.

## Recommendation

- **Run it on demand, not weekly in CI.** One run of 80 mutants takes about a minute on a 250-line module, but it grows with module size times test time, and a survivor needs a person (or the agent) to decide "real gap or equivalent". A weekly job would produce a list nobody acts on.
- **Use it as a review step for new pure modules**: when a module with business rules is added or rewritten, run `node scripts/mutation-pilot.mjs --file <module> --tests <its tests>` once and close the real survivors. The agent can do this in the PR.
- **Target** pure domain modules only (goal levels, rounding, period math, progression). Skip routes, SQL and components: their tests are about wiring, and most mutants there would only show a slow test run.
- **Adopt StrykerJS only if** the pilot is spread to more than about 5 modules in the apps, because it handles TypeScript, parallel runs and incremental mode. It goes through the dependency policy first (a devDependency in the app repo, not here).

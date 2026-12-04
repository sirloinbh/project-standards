# #1338 Coverage numbers in the metrics report

## Why

The coverage step (#1338, fixed in #1473) printed its numbers only in each run's log and job summary, so `docs/metrics.md` could not show them. The compliance run reads the GitHub API only.

## Changes

| File | Change |
|---|---|
| `scripts/coverage-summary.mjs` | A passing line is now a `::notice title=Test coverage::…` workflow command, so the numbers become an annotation of the verify job (a failing line stays `::error`) |
| `scripts/lib/metrics.mjs` | `coverageNumbers` reads the annotations of the verify job of the newest successful `ci.yml` run on main (`parseCoverageNotices` parses the lines); two new columns, "Backend line coverage" and "Frontend line coverage" |
| `scripts/test/metrics.test.mjs` | Tests for parsing, the API walk, the nulls and the columns |

## Notes

- A repo whose CI has not run the new step yet, one without a frontend measurement, or a value the token cannot read shows `-`, as the other columns do. The numbers appear in the first compliance run after each app has synced the new `.standards/coverage-summary.mjs`.

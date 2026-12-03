# #1306 Report engineering numbers

## Change

- `scripts/lib/metrics.mjs`: per repo, the merged PR counts (total and last 30 days, from the search API) and the median minutes of the newest 20 successful `ci` runs on main. Every value is read separately, and one the token cannot read shows as `-`. `renderMetrics` writes `docs/metrics.md`.
- `scripts/compliance.mjs`: the daily compliance run collects the numbers and writes `docs/metrics.md` into the same report PR as `docs/compliance.md` (generated file, edited only by the run).
- `scripts/load-probe.mjs`: a small load probe with Node built-ins (GET only, concurrency, p50/p95, errors). Its JSON saved as `docs/metrics-latency.json` fills the response-times table.
- Tests: `scripts/test/metrics.test.mjs` covers the collector, the report and the probe; `compliance.test.mjs` and `ops.test.mjs` list the new report file.

## Not collected, and why

- Test counts and Lighthouse scores live in CI logs and run summaries, not in an API that needs no log download; the report says so. The coverage step (#1338) and the Lighthouse step already print their numbers in each run summary.
- No load run exists yet: the table says so until someone runs the probe against a local stack and commits the JSON.

## Verification

- `npm run check`.
- `docs/metrics.md` appears with the next daily compliance run (it opens or updates the `chore/compliance-report` PR).

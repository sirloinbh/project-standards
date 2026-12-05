# #1478 Turn on README screenshots for mock-trading

## Why

mock-trading#24 (product README) needs two screenshots. The screenshots workflow (#1304) makes them from fake seed data in CI, as for workout-memo.

## Changes

| File | Change |
|---|---|
| `registry/projects.json` | mock-trading `features.screenshots: true` |

## Notes

The next mock-trading sync PR adds `e2e/readme-screenshots.spec.ts` and `.github/workflows/screenshots.yml`. mock-trading then adds `e2e/readme-screenshots.config.ts` (a seed through its API). User step: Settings > Actions > General > "Allow GitHub Actions to create and approve pull requests" in mock-trading, then run the `screenshots` workflow once.

# #1335 Raise the shared package pins (tsconfig 1.1.0, eslint-config 1.3.0)

## Why

`@sirloinbh/tsconfig` 1.1.0 (strictest preset, #1335) and `@sirloinbh/eslint-config` 1.3.0 (module boundaries, #1346) are published (publish runs 47602791200 and 47602791134). After a package release the agent raises the version in `versions.json` (sync-and-deploy rules).

## Changes

| File | Change |
|---|---|
| `versions.json` | `@sirloinbh/tsconfig` 1.0.0 → 1.1.0, `@sirloinbh/eslint-config` 1.2.0 → 1.3.0 |
| `docs/versions.md` | Regenerated |
| `scripts/test/templates.test.mjs` | The expected tsconfig pin is 1.1.0 |

## Notes

The new options are off by default (`strictest` preset opt-in, `boundaries` off), so the sync PRs change only the pins. Turning on the icon import rule and the strictest preset per app is separate card work.

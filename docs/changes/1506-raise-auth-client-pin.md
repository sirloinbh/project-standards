# #1506 Raise the auth-client pin to 1.1.1

## Why

`@sirloinbh/auth-client` 1.1.1 (types only: optional properties accept `undefined`, so `meHandler` and the middleware compile under the strictest tsconfig preset) is published (publish run 47619520000). After a package release the agent raises the version in `versions.json`.

## Changes

| File | Change |
|---|---|
| `versions.json` | `@sirloinbh/auth-client` 1.1.0 → 1.1.1 |
| `docs/versions.md` | Regenerated |

## Notes

No run-time change. Each app's sync PR needs its lockfile aligned (`npm install --ignore-scripts`) before CI passes.

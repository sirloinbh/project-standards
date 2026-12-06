# #1503 Fix the TS2345 typecheck error in the scaffolded sign-in test

## Why

`scaffold/app/backend/test/sign-in.test.ts` (added in #1455) passed an array of `{ 'sec-fetch-site': string }` and `{}` to a function that takes `Record<string, string>`, so `tsc` failed with TS2345 in a new scaffold. lane-5 found it in the home app and fixed it there.

## Changes

| File | Change |
|---|---|
| `scaffold/app/backend/test/sign-in.test.ts` | The header list is typed `Record<string, string>[]` |

## Notes

news-digest and mock-trading carry an older `sign-in.test.ts` without this loop, so no app needs a fix. Only scaffolds created since #1455 (home) had it.

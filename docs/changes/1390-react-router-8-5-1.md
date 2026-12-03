# #1390 Raise the react-router pin to 8.5.1

## Change

- `versions.json`: `react-router` 8.5.1 (was 8.4.0). The scaffold template and `docs/versions.md` follow.

## Why

The Dependabot group PRs in the apps failed `verify` because the managed field `dependencies.react-router` is pinned centrally. With the pin at 8.5.1 the sync PRs and the Dependabot PRs agree.

## Verification

- `npm run check`.
- Real-app check (LANES rule 7): in a clean app clone, `react-router` 8.5.1, `npm install --ignore-scripts`, lint, typecheck and tests.

## Follow-ups

- Single-package Dependabot PRs fail `npm ci` (stale lockfile); close them as superseded by the group PR or the sync PR.

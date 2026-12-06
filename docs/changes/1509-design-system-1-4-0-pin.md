# #1509 design-system v1.4.0 pin: files the apps receive

## Why

The 1.4.0 kit delivers about 150 new files: 33 new component folders (chart, touch-actions, settings, and so on) and `lib/use-reduced-motion.ts`. The apps' `format:check` (the release check in a clean clone) failed on `chart/goal-chart.tsx` and `touch-actions/swipe-to-delete.tsx`, because the managed kit files are checked by hash and must be in `.prettierignore` like the earlier kit folders.

## Changes

| File | Change |
|---|---|
| `templates/app/.prettierignore.tmpl` | The new kit folders and `frontend/src/lib/use-reduced-motion.ts` are ignored by Prettier |
| `scripts/test/fixtures/sync-snapshot.json` | Regenerated for the 1.4.0 file list (`UPDATE_SNAPSHOT=1 npm test`); 153 files added, all kit files |

## Notes

Together with #1510 (the renderer keeps `style={{ height }}` as code) the pin renders cleanly. A kit file that Prettier would reformat must be listed here until the whole kit folder is ignored in one rule.

## `@testing-library/user-event` for every app

The 1.4.0 kit tests import `@testing-library/user-event`. It was an optional dependency (applied only where an app already had it), so the release check failed at the frontend typecheck in every other app. `versions.json` moves it from `optionalDependencies.frontend.devDependencies` to `dependencies.frontend.devDependencies` (same pinned version 14.6.8, already approved); each app's sync PR adds it to `frontend/package.json` and the lockfile is aligned in that PR. `docs/dependency-policy.md` is updated.

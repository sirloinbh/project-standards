# Keep Prettier off two design-system 1.4.1 kit files (#1517)

design-system v1.4.1 ships `goal-chart.tsx` and `swipe-to-delete.tsx` with a Tailwind class order that differs under the
app stylesheet, so every app's `prettier --check` and the release check failed on the 1.4.1 pin.

- `templates/app/.prettierignore.tmpl` now lists both files (the kit is central code, like the other managed files).
- Remove the two lines when a design-system release formats them under the app theme.

## user-event is now a shared frontend devDependency

The 1.4.1 kit tests (form-errors, inline-edit, type-to-confirm, unsaved-changes) import `@testing-library/user-event`, so an app without it failed `tsc --noEmit`. `versions.json` moves it from `optionalDependencies` to `dependencies.frontend.devDependencies`; the sync PRs add it to each app (lockfile-align commit where needed). The two tests that used it as the optional example now use `@vitest/coverage-v8`.

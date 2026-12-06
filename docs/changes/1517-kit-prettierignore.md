# Keep Prettier off two design-system 1.4.1 kit files (#1517)

design-system v1.4.1 ships `goal-chart.tsx` and `swipe-to-delete.tsx` with a Tailwind class order that differs under the
app stylesheet, so every app's `prettier --check` and the release check failed on the 1.4.1 pin.

- `templates/app/.prettierignore.tmpl` now lists both files (the kit is central code, like the other managed files).
- Remove the two lines when a design-system release formats them under the app theme.

# #1252 sign-in.tsx uses the shared SignOutIcon

- Issue: [#1252](https://github.com/sirloinbh/project-standards/issues/1252)
- Branch: `fix/1252-sign-in-shared-icon`
- Related: #1221 (apply the UI spec and the shared icon map), #70 in design-system (the icon map)

## Cause

`templates/ui/frontend/src/sign-in.tsx` is a managed file in every app. It imported `LogOutIcon` straight from `lucide-react`, although `lib/icons` (design-system v1.1.0) maps the "Sign out" meaning to `SignOutIcon`. The icon import check (`iconImportConfig()`) reports the file, and an app cannot fix it: the standards check fails on a changed managed file. Switching the check on would have failed all 8 apps.

## Changes - 2026-11-29

- `templates/ui/frontend/src/sign-in.tsx`: no `lucide-react` import; the sign-out button renders `SignOutIcon` from `./lib/icons` (the same `LogOut` icon, so nothing changes on screen).
- The sync snapshot lists files, not their content, so it does not change.

## Verification

- In a clean clone of life-journal (main, with `lib/icons.ts` from the v1.1.0 sync) with the new file in place: format check, lint, typecheck and the frontend tests (616) pass, and a local `iconImportConfig()` run no longer reports `sign-in.tsx`.
- `npm run check`: see the PR.
- After merging, the sync PRs of the 8 apps carry the file; each must pass the app CI before the central icon check (lane-2) is switched on.
- Not part of this change: the generated `lib/apps.ts` imports the registry icon from `lucide-react` by name on purpose (#1213), so the central `iconImportConfig()` entry should exclude `frontend/src/lib/apps.ts`.

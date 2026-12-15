# #1597 AccountMenu in every app's top bar

- Issue: https://github.com/sirloinbh/project-standards/issues/1597 (epic #1588)
- Branch: `feat/1597-account-menu-top-bar`

## Purpose

The user wants to see their own information from any app. The managed `sign-in.tsx` shows the design system's `AccountMenu` (design-system v1.9.0, pinned in #1673) instead of the name and a sign-out icon.

## Changes

- `templates/ui/frontend/src/sign-in.tsx`: `AccountActions` (the name the apps' top bars already use, so no app file changes) renders `AccountMenu` with the session's name, email, plan and picture, "My account" linking to `https://auth.<domain>/account?returnTo=<this page>`, and "Sign out" returning to the app origin. Nothing is shown without a sign-in.
- `scripts/test/sign-out-icon.test.mjs` is replaced by `scripts/test/account-menu-top-bar.test.mjs` (the same source check for the new menu).

## Notes

- The apps get `components/account-menu/` from the design-system delivery together with this file in the same sync. An app's own tests that look for the "Sign out" link in the top bar now have to open the menu first; the sync PRs show it.
- The account center page `/account` is the shared-auth page (#1598, #1599).

## Verification

- `npm run check`; the e2e check on one app is done on its sync PR.
